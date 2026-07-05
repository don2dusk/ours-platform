import { BadRequestError } from "../../utils/apiError";
import type { ExtractionFields, ExtractionResult, GateVerdict } from "../../types";

interface RawGate {
  verdict: string;
  reasoning: string;
  confidence: number;
}

interface RawResponse {
  extraction: Record<string, unknown>;
  gates: {
    named_principle: RawGate;
    replicable_problem: RawGate;
    demonstrable_outcome: RawGate;
  };
  overall_confidence: number;
}

function parseVerdict(raw: string | undefined): GateVerdict {
  if (raw === "pass" || raw === "partial" || raw === "fail") return raw;
  return "fail"; // conservative default
}

function parseGate(raw: RawGate | undefined) {
  return {
    verdict: parseVerdict(raw?.verdict),
    reasoning: raw?.reasoning ?? "No reasoning provided",
    confidence: typeof raw?.confidence === "number" ? raw.confidence : 0,
  };
}

function parseExtraction(raw: Record<string, unknown>): ExtractionFields {
  const credits = Array.isArray(raw["c1_additional_credits"])
    ? (raw["c1_additional_credits"] as Array<Record<string, unknown>>).map((c) => ({
        name: String(c["name"] ?? ""),
        role: c["role"] != null ? String(c["role"]) : undefined,
        contact: c["contact"] != null ? String(c["contact"]) : undefined,
      }))
    : [];

  return {
    m1Name: raw["m1_name"] != null ? String(raw["m1_name"]) : undefined,
    m1Discipline: raw["m1_discipline"] != null ? String(raw["m1_discipline"]) : undefined,
    m1Years: typeof raw["m1_years"] === "number" ? raw["m1_years"] : undefined,
    m2Location: raw["m2_location"] != null ? String(raw["m2_location"]) : undefined,
    m3Sector: raw["m3_sector"] != null ? String(raw["m3_sector"]) : undefined,
    s1SpaceDescription: raw["s1_space_description"] != null ? String(raw["s1_space_description"]) : undefined,
    s2ProblemStatement: raw["s2_problem_statement"] != null ? String(raw["s2_problem_statement"]) : undefined,
    s2AcutelyFeltBy: raw["s2_acutely_felt_by"] != null ? String(raw["s2_acutely_felt_by"]) : undefined,
    st1CulturalPrinciple: raw["st1_cultural_principle"] != null ? String(raw["st1_cultural_principle"]) : undefined,
    st2Provenance: raw["st2_provenance"] != null ? String(raw["st2_provenance"]) : undefined,
    sol1WhatWasBuilt: raw["sol1_what_was_built"] != null ? String(raw["sol1_what_was_built"]) : undefined,
    sol2Outcome: raw["sol2_outcome"] != null ? String(raw["sol2_outcome"]) : undefined,
    sy1Replicable: typeof raw["sy1_replicable"] === "boolean" ? raw["sy1_replicable"] : undefined,
    sy1ReplicationConditions: raw["sy1_replication_conditions"] != null ? String(raw["sy1_replication_conditions"]) : undefined,
    sy2TransferableKnowledge: raw["sy2_transferable_knowledge"] != null ? String(raw["sy2_transferable_knowledge"]) : undefined,
    c1AdditionalCredits: credits,
    c2Consent: typeof raw["c2_consent"] === "boolean" ? raw["c2_consent"] : false,
  };
}

export function parseExtractionResponse(rawText: string): ExtractionResult {
  let parsed: RawResponse;

  // The assistant turn is prefilled with "{", so the model's continuation omits
  // it — prepend it back. Also tolerate a stray markdown fence or preamble in
  // case the prefill is ever dropped, by slicing to the outermost braces.
  let jsonText = "{" + rawText;
  const fenced = jsonText.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenced?.[1]) jsonText = fenced[1];
  const start = jsonText.indexOf("{");
  const end = jsonText.lastIndexOf("}");
  if (start !== -1 && end !== -1 && end > start) {
    jsonText = jsonText.slice(start, end + 1);
  }

  try {
    parsed = JSON.parse(jsonText) as RawResponse;
  } catch {
    throw new BadRequestError("Agent returned malformed JSON");
  }

  if (!parsed.gates || !parsed.extraction) {
    throw new BadRequestError("Agent response missing required fields");
  }

  return {
    extraction: parseExtraction(parsed.extraction),
    gates: {
      namedPrinciple: parseGate(parsed.gates.named_principle),
      replicableProblem: parseGate(parsed.gates.replicable_problem),
      demonstrableOutcome: parseGate(parsed.gates.demonstrable_outcome),
      overallConfidence: typeof parsed.overall_confidence === "number" ? parsed.overall_confidence : 0,
    },
    confidence: typeof parsed.overall_confidence === "number" ? parsed.overall_confidence : 0,
  };
}
