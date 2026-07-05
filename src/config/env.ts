import { z } from "zod";
import dotenv from "dotenv";

dotenv.config();

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),
  PORT: z.coerce.number().default(3000),

  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  DIRECT_URL: z.string().optional(),

  JWT_PRIVATE_KEY_BASE64: z.string().default(""),
  JWT_PUBLIC_KEY_BASE64: z.string().default(""),
  JWT_ACCESS_TTL: z.string().default("15m"),
  REFRESH_TOKEN_TTL_DAYS: z.coerce.number().default(30),

  AWS_REGION: z.string().default("us-east-1"),
  AWS_BEDROCK_MODEL_ID: z
    .string()
    .default("us.anthropic.claude-sonnet-4-5-20250929-v1:0"),

  EXTRACTION_QUEUE_URL: z.string().optional(),
  DOCUMENTS_BUCKET: z.string().optional(),

  SES_FROM_ADDRESS: z.string().optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  const issues = parsed.error.issues
    .map((i) => `  ${i.path.join(".")}: ${i.message}`)
    .join("\n");
  console.error(`\nMissing or invalid environment variables:\n${issues}\n`);
  process.exit(1);
}

export const env = parsed.data;
