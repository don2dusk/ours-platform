import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";
import { env } from "../../config/env";

const bedrock = new BedrockRuntimeClient({ region: env.AWS_REGION });

const VALID_SECTORS = ["health", "housing", "infrastructure", "culture", "education", "other"];

export async function extractStoryMetadata(documentText: string): Promise<{
  title: string | null;
  sector: string | null;
  country: string | null;
}> {
  const excerpt = documentText.slice(0, 6000);

  const prompt = `You are analyzing a design story document. Extract the following fields and return them as a JSON object with no extra text.

Fields:
- title: A concise title (max 10 words) capturing what this story is about. null if unclear.
- sector: One of exactly: health, housing, infrastructure, culture, education, other. null if none fit.
- country: The country this story took place in (English name). null if not mentioned.

Document:
"""
${excerpt}
"""

Respond with ONLY a JSON object, e.g.: {"title": "...", "sector": "...", "country": "..."}`;

  const response = await bedrock.send(
    new InvokeModelCommand({
      modelId: env.AWS_BEDROCK_MODEL_ID,
      contentType: "application/json",
      accept: "application/json",
      body: JSON.stringify({
        anthropic_version: "bedrock-2023-05-31",
        max_tokens: 256,
        temperature: 0, // deterministic metadata detection
        messages: [{ role: "user", content: prompt }],
      }),
    })
  );

  const parsed = JSON.parse(new TextDecoder().decode(response.body));
  const rawText: string = parsed.content[0]?.text ?? "{}";
  const jsonMatch = rawText.match(/\{[\s\S]*\}/);
  const json = jsonMatch ? JSON.parse(jsonMatch[0]) : {};

  return {
    title: typeof json.title === "string" && json.title !== "null" ? json.title : null,
    sector: VALID_SECTORS.includes(json.sector) ? (json.sector as string) : null,
    country: typeof json.country === "string" && json.country !== "null" ? json.country : null,
  };
}
