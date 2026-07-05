import path from "node:path";
import { readFileSync } from "node:fs";
import { defineConfig } from "prisma/config";

// Load .env manually — Prisma CLI doesn't run through the app's dotenv loader.
function loadEnv() {
  try {
    const raw = readFileSync(path.join(import.meta.dirname, ".env"), "utf8");
    for (const line of raw.split("\n")) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) process.env[key] = val;
    }
  } catch {
    // .env not present — rely on shell environment
  }
}

loadEnv();

const dbUrl = process.env["DATABASE_URL"];
if (!dbUrl) throw new Error("DATABASE_URL is not set");

// DIRECT_URL bypasses pgbouncer — required for migrations and Prisma CLI
// operations (studio, introspection). Falls back to DATABASE_URL when not set.
const directUrl = process.env["DIRECT_URL"] ?? dbUrl;

export default defineConfig({
  schema: path.join(import.meta.dirname, "prisma/schema.prisma"),
  datasource: {
    // CLI (migrate, studio, introspect) uses the session-mode / direct URL.
    // Runtime queries use DATABASE_URL via PrismaPg adapter in database.ts.
    url: directUrl,
  },
});
