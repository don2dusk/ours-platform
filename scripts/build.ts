import { build } from "esbuild";
import path from "path";

const handlers = [
  "auth",
  "stories",
  "contributors",
  "agent",
  "extraction",
  "admin",
  "index",
];

async function run() {
  console.log("[Build] Bundling Lambda handlers...\n");

  await Promise.all(
    handlers.map(async (name) => {
      const entryPoint = path.resolve(`src/handlers/${name}.ts`);
      const outfile = path.resolve(`dist/${name}/index.js`);

      await build({
        entryPoints: [entryPoint],
        bundle: true,
        platform: "node",
        target: "node20",
        outfile,
        // AWS Lambda runtime already includes the AWS SDK — don't bundle it
        external: ["@aws-sdk/*"],
        minify: true,
        sourcemap: true,
        // Prisma client requires these to be external in Lambda
        // (the generated client is uploaded separately)
        // external: [...existing, "@prisma/client"],
      });

      console.log(`[Build] ✓ ${name} → dist/${name}/index.js`);
    })
  );

  console.log("\n[Build] Done.");
}

run().catch((err) => {
  console.error("[Build] Failed:", err);
  process.exit(1);
});
