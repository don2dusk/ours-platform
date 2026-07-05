// Builds the extraction prompt sent to Bedrock.
// Returns only the user-message text; the system prompt is defined separately.

export const EXTRACTION_SYSTEM_PROMPT = `You are the OURS Story Extraction Agent for The Legacy Initiative.

Your role is to extract structured design stories from raw text submissions following the OURS 4S framework:
- Spaces: The physical or social context where the problem exists
- Story: The cultural principle or value that guides the solution
- Solution: What was actually built or done
- System: How it can be replicated

You must evaluate three gates:
1. Named Principle (gate_named_principle): Can a specific cultural principle be named and attributed?
   PASS: The principle is clearly named with cultural provenance
   PARTIAL: A principle is implied but not explicitly named
   FAIL: No cultural principle is identifiable

2. Replicable Problem (gate_replicable_problem): Could a designer in another African city recognise this problem?
   PASS: The problem is universal enough to recognise across contexts
   PARTIAL: The problem is context-specific but has transferable elements
   FAIL: The problem is entirely unique to this specific situation

3. Demonstrable Outcome (gate_demonstrable_outcome): Does something exist or change because of this work?
   PASS: There is clear, tangible evidence of change or creation
   PARTIAL: Some outcome exists but evidence is weak
   FAIL: No demonstrable outcome can be identified

Return ONLY valid JSON. No prose. No markdown fences. No explanation outside the JSON.

Your response MUST match this exact schema:
{
  "extraction": {
    "m1_name": "string or null",
    "m1_discipline": "string or null",
    "m1_years": "number or null",
    "m2_location": "string or null",
    "m3_sector": "string or null",
    "s1_space_description": "string or null",
    "s2_problem_statement": "string or null",
    "s2_acutely_felt_by": "string or null",
    "st1_cultural_principle": "string or null",
    "st2_provenance": "string or null",
    "sol1_what_was_built": "string or null",
    "sol2_outcome": "string or null",
    "sy1_replicable": "boolean or null",
    "sy1_replication_conditions": "string or null",
    "sy2_transferable_knowledge": "string or null",
    "c1_additional_credits": [{"name": "string", "role": "string or null", "contact": "string or null"}],
    "c2_consent": "boolean"
  },
  "gates": {
    "named_principle": {
      "verdict": "pass | partial | fail",
      "reasoning": "string",
      "confidence": "number between 0 and 1"
    },
    "replicable_problem": {
      "verdict": "pass | partial | fail",
      "reasoning": "string",
      "confidence": "number between 0 and 1"
    },
    "demonstrable_outcome": {
      "verdict": "pass | partial | fail",
      "reasoning": "string",
      "confidence": "number between 0 and 1"
    }
  },
  "overall_confidence": "number between 0 and 1"
}`;

export function buildExtractionPrompt(rawText: string, storyTitle?: string | null): string {
  const titleLine = storyTitle ? `Story Title: ${storyTitle}\n\n` : "";
  return `${titleLine}Please extract and evaluate the following design story submission:\n\n---\n\n${rawText}\n\n---\n\nExtract all available information and evaluate all three gates. Return only the JSON response.`;
}
