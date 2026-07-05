import {
  BedrockRuntimeClient,
  InvokeModelCommand,
} from "@aws-sdk/client-bedrock-runtime";
import { prisma } from "../../config/database";
import { env } from "../../config/env";
import { logAudit } from "../auditService";
import { transitionStatus } from "../storyService";
import { buildExtractionPrompt, EXTRACTION_SYSTEM_PROMPT } from "./prompts";
import { parseExtractionResponse } from "./parser";
import { BadRequestError, ConflictError, NotFoundError } from "../../utils/apiError";
import type { StoryStatus } from "../../types";

export async function runExtraction(
  storyId: string,
  userId: string
): Promise<void> {
  // Step 1: Pre-flight validation
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");
  if (story.status !== "submitted") {
    throw new BadRequestError("Story must be in 'submitted' status to extract");
  }

  const activeSession = await prisma.agentSession.findFirst({
    where: {
      storyId,
      status: { in: ["pending", "running"] },
    },
  });
  if (activeSession) {
    throw new ConflictError("An extraction is already in progress for this story");
  }

  // Step 2: Create agent session
  const session = await prisma.agentSession.create({
    data: {
      storyId,
      userId,
      agentProvider: "bedrock",
      modelId: env.AWS_BEDROCK_MODEL_ID,
      status: "pending",
    },
  });

  try {
    // Step 3: Transition story and start session
    await transitionStatus(storyId, "in_extraction", userId);
    await prisma.agentSession.update({
      where: { id: session.id },
      data: { status: "running", startedAt: new Date() },
    });

    await logAudit({
      userId,
      action: "story.extraction_started",
      entityType: "story",
      entityId: storyId,
      newValues: { sessionId: session.id },
    });

    // Step 4: Invoke Bedrock — IAM auth from Lambda execution role
    const client = new BedrockRuntimeClient({ region: env.AWS_REGION });

    // Prefer uploaded document text; fall back to manually entered cultural principle
    const sourceText = story.documentText || story.culturalPrinciple || "";
    const promptText = buildExtractionPrompt(sourceText, story.title);

    const requestBody = {
      anthropic_version: "bedrock-2023-05-31",
      max_tokens: 4096,
      temperature: 0, // deterministic — same input produces the same extraction
      system: EXTRACTION_SYSTEM_PROMPT,
      messages: [
        { role: "user", content: promptText },
        // Prefill the assistant turn so the model continues pure JSON and
        // cannot emit a preamble or markdown fence before the object.
        { role: "assistant", content: "{" },
      ],
    };

    const command = new InvokeModelCommand({
      modelId: env.AWS_BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify(requestBody),
    });

    const bedrockResponse = await client.send(command);
    const rawBody = new TextDecoder().decode(bedrockResponse.body);
    const bedrockParsed = JSON.parse(rawBody) as {
      content: Array<{ text: string }>;
      usage?: { input_tokens: number; output_tokens: number };
    };

    const rawLlmText = bedrockParsed.content[0]?.text ?? "";
    const tokensUsed =
      (bedrockParsed.usage?.input_tokens ?? 0) +
      (bedrockParsed.usage?.output_tokens ?? 0);

    // Step 5–6: Parse and evaluate
    const result = parseExtractionResponse(rawLlmText);
    const { gates } = result;

    const gateNamedPrinciple = gates.namedPrinciple.verdict;
    const gateReplicableProblem = gates.replicableProblem.verdict;
    const gateDemonstrableOutcome = gates.demonstrableOutcome.verdict;
    const gatesAllPassed =
      gateNamedPrinciple === "pass" &&
      gateReplicableProblem === "pass" &&
      gateDemonstrableOutcome === "pass";

    // Step 7: Upsert extraction record
    const { extraction } = result;
    await prisma.storyExtraction.upsert({
      where: { storyId },
      create: {
        storyId,
        m1Name: extraction.m1Name,
        m1Discipline: extraction.m1Discipline,
        m1Years: extraction.m1Years,
        m2Location: extraction.m2Location,
        m3Sector: extraction.m3Sector,
        s1SpaceDescription: extraction.s1SpaceDescription,
        s2ProblemStatement: extraction.s2ProblemStatement,
        s2AcutelyFeltBy: extraction.s2AcutelyFeltBy,
        st1CulturalPrinciple: extraction.st1CulturalPrinciple,
        st2Provenance: extraction.st2Provenance,
        sol1WhatWasBuilt: extraction.sol1WhatWasBuilt,
        sol2Outcome: extraction.sol2Outcome,
        sy1Replicable: extraction.sy1Replicable,
        sy1ReplicationConditions: extraction.sy1ReplicationConditions,
        sy2TransferableKnowledge: extraction.sy2TransferableKnowledge,
        c1AdditionalCredits: extraction.c1AdditionalCredits as object[],
        c2Consent: extraction.c2Consent,
        gateNamedPrinciple,
        gateReplicableProblem,
        gateDemonstrableOutcome,
        gatesAllPassed,
      },
      update: {
        m1Name: extraction.m1Name,
        m1Discipline: extraction.m1Discipline,
        m1Years: extraction.m1Years,
        m2Location: extraction.m2Location,
        m3Sector: extraction.m3Sector,
        s1SpaceDescription: extraction.s1SpaceDescription,
        s2ProblemStatement: extraction.s2ProblemStatement,
        s2AcutelyFeltBy: extraction.s2AcutelyFeltBy,
        st1CulturalPrinciple: extraction.st1CulturalPrinciple,
        st2Provenance: extraction.st2Provenance,
        sol1WhatWasBuilt: extraction.sol1WhatWasBuilt,
        sol2Outcome: extraction.sol2Outcome,
        sy1Replicable: extraction.sy1Replicable,
        sy1ReplicationConditions: extraction.sy1ReplicationConditions,
        sy2TransferableKnowledge: extraction.sy2TransferableKnowledge,
        c2Consent: extraction.c2Consent,
        gateNamedPrinciple,
        gateReplicableProblem,
        gateDemonstrableOutcome,
        gatesAllPassed,
      },
    });

    // Step 8: Determine next story status
    let nextStatus: StoryStatus;
    if (gatesAllPassed) {
      nextStatus =
        story.consentGiven && extraction.c2Consent ? "archived" : "archive_ready";
    } else if (gateReplicableProblem === "fail") {
      nextStatus = "rejected";
    } else {
      nextStatus = "needs_development";
    }

    await transitionStatus(storyId, nextStatus, userId);

    if (nextStatus === "archived") {
      await prisma.story.update({
        where: { id: storyId },
        data: { archivedAt: new Date() },
      });
    }

    // Step 9: Finalize session
    await prisma.agentSession.update({
      where: { id: session.id },
      data: {
        status: "completed",
        completedAt: new Date(),
        tokensUsed,
        extractedData: extraction as object,
        gateResults: gates as object,
        sessionRef: bedrockResponse.$metadata.requestId,
      },
    });

    await logAudit({
      userId,
      action: "story.extraction_completed",
      entityType: "story",
      entityId: storyId,
      newValues: { nextStatus, gatesAllPassed, sessionId: session.id },
    });
  } catch (err) {
    // Step 10: Error recovery
    await prisma.agentSession.update({
      where: { id: session.id },
      data: {
        status: "failed",
        completedAt: new Date(),
        errorMessage: err instanceof Error ? err.message : String(err),
      },
    });

    // Roll story back to submitted so it can be retried
    await prisma.story.update({
      where: { id: storyId },
      data: { status: "submitted" },
    });

    await logAudit({
      userId,
      action: "story.extraction_failed",
      entityType: "story",
      entityId: storyId,
      newValues: {
        error: err instanceof Error ? err.message : String(err),
        sessionId: session.id,
      },
    });

    throw err;
  }
}
