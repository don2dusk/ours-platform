import { prisma } from "../config/database";
import { logAudit } from "./auditService";
import { NotFoundError } from "../utils/apiError";
import type { UpdateContributorBody } from "../types";

export async function getProfileByUserId(userId: string) {
  const contributor = await prisma.contributor.findUnique({
    where: { userId },
    include: { user: { select: { email: true, fullName: true, role: true } } },
  });
  if (!contributor) throw new NotFoundError("Contributor profile not found");
  return contributor;
}

export async function getProfileById(contributorId: string) {
  const contributor = await prisma.contributor.findUnique({
    where: { id: contributorId },
    include: { user: { select: { fullName: true } } },
  });
  if (!contributor) throw new NotFoundError("Contributor not found");
  return contributor;
}

export async function updateProfile(
  userId: string,
  body: UpdateContributorBody
): Promise<ReturnType<typeof getProfileByUserId>> {
  const contributor = await prisma.contributor.findUnique({
    where: { userId },
  });
  if (!contributor) throw new NotFoundError("Contributor profile not found");

  const updated = await prisma.contributor.update({
    where: { userId },
    data: {
      discipline: body.discipline,
      yearsOfPractice: body.yearsOfPractice,
      country: body.country,
      community: body.community,
      urbanRural: body.urbanRural as never,
    },
    include: { user: { select: { email: true, fullName: true, role: true } } },
  });

  await logAudit({
    userId,
    action: "contributor.updated",
    entityType: "contributor",
    entityId: contributor.id,
    newValues: body as object,
  });

  return updated;
}
