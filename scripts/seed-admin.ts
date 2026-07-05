import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { Pool } from "pg";
import bcrypt from "bcryptjs";

const ADMIN_EMAIL = process.env["SEED_ADMIN_EMAIL"] ?? "admin@ours.platform";
const ADMIN_PASSWORD = process.env["SEED_ADMIN_PASSWORD"] ?? "OursAdmin2025!";
const ADMIN_NAME = process.env["SEED_ADMIN_NAME"] ?? "OURS Admin";

const pool = new Pool({
  connectionString: process.env["DIRECT_URL"] ?? process.env["DATABASE_URL"],
});
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter } as never);

async function main() {
  const existing = await prisma.user.findUnique({ where: { email: ADMIN_EMAIL } });

  if (existing) {
    if (existing.role !== "admin") {
      await prisma.user.update({
        where: { email: ADMIN_EMAIL },
        data: { role: "admin" },
      });
      console.log(`Updated existing user to admin: ${ADMIN_EMAIL}`);
    } else {
      console.log(`Admin already exists: ${ADMIN_EMAIL}`);
    }
    return;
  }

  const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

  await prisma.user.create({
    data: {
      email: ADMIN_EMAIL,
      passwordHash,
      fullName: ADMIN_NAME,
      role: "admin",
      status: "active",
      emailVerifiedAt: new Date(),
    },
  });

  console.log("\n✅ Admin account created");
  console.log(`   Email:    ${ADMIN_EMAIL}`);
  console.log(`   Password: ${ADMIN_PASSWORD}`);
  console.log("\nChange the password after first login.\n");
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => pool.end());
