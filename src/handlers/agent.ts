import middy from "@middy/core";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { createRouter, buildRoute, ok, accepted } from "../router/router";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { errorHandler } from "../middleware/errorHandler";
import { requestLogger } from "../middleware/requestLogger";
import { prisma } from "../config/database";
import { env } from "../config/env";
import { BadRequestError, ConflictError, NotFoundError } from "../utils/apiError";
import type { AuthenticatedEvent } from "../types";

const sqsClient = new SQSClient({ region: env.AWS_REGION });

// ─── Route handlers ───────────────────────────────────────────────────────────

async function handleTriggerExtraction(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");

  const force = event.queryStringParameters?.["force"] === "true";

  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  // When force=true, cancel stuck sessions and reset status so re-run can proceed
  if (force) {
    await prisma.agentSession.updateMany({
      where: { storyId, status: { in: ["pending", "running"] } },
      data: { status: "failed", errorMessage: "Cancelled by admin — force re-run", completedAt: new Date() },
    });
    if (story.status === "in_extraction") {
      await prisma.story.update({
        where: { id: storyId },
        data: { status: "submitted" },
      });
      story.status = "submitted";
    }
  }

  if (story.status !== "submitted") {
    throw new BadRequestError(`Story must be in 'submitted' status (current: ${story.status})`);
  }

  const activeSession = await prisma.agentSession.findFirst({
    where: { storyId, status: { in: ["pending", "running"] } },
  });
  if (activeSession) {
    throw new ConflictError("Extraction already in progress for this story");
  }

  // Create a pending session record before enqueuing
  const session = await prisma.agentSession.create({
    data: {
      storyId,
      userId: event.user!.sub,
      agentProvider: "bedrock",
      modelId: env.AWS_BEDROCK_MODEL_ID,
      status: "pending",
    },
  });

  if (!env.EXTRACTION_QUEUE_URL) {
    throw new BadRequestError("Extraction queue not configured");
  }

  await sqsClient.send(
    new SendMessageCommand({
      QueueUrl: env.EXTRACTION_QUEUE_URL,
      MessageBody: JSON.stringify({
        storyId,
        userId: event.user!.sub,
        sessionId: session.id,
      }),
    })
  );

  return accepted({ sessionId: session.id, message: "Extraction queued" });
}

async function handleListSessions(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");

  const sessions = await prisma.agentSession.findMany({
    where: { storyId },
    orderBy: { createdAt: "desc" },
  });
  return ok(sessions);
}

async function handleGetSession(event: AuthenticatedEvent) {
  const sessionId = event.pathParameters?.["sessionId"];
  if (!sessionId) throw new BadRequestError("sessionId is required");

  const session = await prisma.agentSession.findUnique({
    where: { id: sessionId },
  });
  if (!session) throw new NotFoundError("Session not found");
  return ok(session);
}

// ─── Router + Lambda handler ──────────────────────────────────────────────────

const toHandler = (h: (e: AuthenticatedEvent) => Promise<ReturnType<typeof ok>>) =>
  h as unknown as (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>;

const router = createRouter([
  buildRoute("POST", "/agent/stories/:storyId/extract", toHandler(handleTriggerExtraction)),
  buildRoute("GET", "/agent/stories/:storyId/sessions", toHandler(handleListSessions)),
  buildRoute("GET", "/agent/sessions/:sessionId", toHandler(handleGetSession)),
]);

export const handler = middy(router)
  .use(requestLogger())
  .use(httpJsonBodyParser({ disableContentTypeError: true }))
  .use(authenticate())
  .use(authorize(["admin", "facilitator"]))
  .use(errorHandler());
