import { prisma } from "../config/database";
import { logAudit } from "./auditService";
import { extractTextFromFile } from "../utils/extractText";
import { readFromS3, generateUploadUrl } from "../utils/s3";
import { extractStoryMetadata } from "./agent/metadata.agent";
import {
  BadRequestError,
  ForbiddenError,
  NotFoundError,
} from "../utils/apiError";
import type {
  CreateStoryBody,
  JwtPayload,
  StoryListFilters,
  StoryResponse,
  StoryStatus,
  UpdateStoryBody,
  UploadDocumentBody,
} from "../types";

const EDITABLE_STATUSES: StoryStatus[] = ["draft"];

function mimeFromFileName(fileName: string): string {
  const ext = fileName.toLowerCase().split(".").pop() ?? "";
  const map: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    txt: "text/plain",
    md: "text/markdown",
  };
  return map[ext] ?? "application/octet-stream";
}

function toResponse(story: {
  id: string;
  contributorId: string;
  createdBy: string;
  status: string;
  title: string | null;
  culturalPrinciple: string | null;
  provenance: string | null;
  sector: string | null;
  country: string | null;
  community: string | null;
  urbanRural: string | null;
  consentGiven: boolean;
  consentAt: Date | null;
  submittedAt: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  documentName?: string | null;
  documentText?: string | null;
}): StoryResponse {
  return {
    id: story.id,
    contributorId: story.contributorId,
    createdBy: story.createdBy,
    status: story.status as StoryStatus,
    title: story.title,
    culturalPrinciple: story.culturalPrinciple,
    provenance: story.provenance,
    sector: story.sector,
    country: story.country,
    community: story.community,
    urbanRural: story.urbanRural,
    consentGiven: story.consentGiven,
    consentAt: story.consentAt,
    submittedAt: story.submittedAt,
    archivedAt: story.archivedAt,
    createdAt: story.createdAt,
    updatedAt: story.updatedAt,
    documentName: story.documentName ?? null,
    hasDocument: !!story.documentText,
  };
}

async function getContributorForUser(userId: string): Promise<{ id: string }> {
  const contributor = await prisma.contributor.findUnique({
    where: { userId },
    select: { id: true },
  });
  if (!contributor)
    throw new BadRequestError("No contributor profile found for this user");
  return contributor;
}

export async function createStory(
  body: CreateStoryBody,
  user: JwtPayload
): Promise<StoryResponse> {
  // Contributors must have an existing profile; admin/facilitator get one created on demand
  let contributor: { id: string };
  if (user.role === "contributor") {
    contributor = await getContributorForUser(user.sub);
  } else {
    const existing = await prisma.contributor.findUnique({
      where: { userId: user.sub },
      select: { id: true },
    });
    contributor = existing ?? await prisma.contributor.create({
      data: { userId: user.sub },
      select: { id: true },
    });
  }

  const story = await prisma.story.create({
    data: {
      contributorId: contributor.id,
      createdBy: user.sub,
      status: "draft",
      title: body.title,
      culturalPrinciple: body.culturalPrinciple,
      provenance: body.provenance,
      sector: body.sector as never,
      country: body.country,
      community: body.community,
      urbanRural: body.urbanRural as never,
      consentGiven: body.consentGiven ?? false,
      consentAt: body.consentGiven ? new Date() : null,
    },
  });

  await logAudit({
    userId: user.sub,
    action: "story.created",
    entityType: "story",
    entityId: story.id,
    newValues: { status: "draft" },
  });

  return toResponse(story);
}

export async function getStory(
  storyId: string,
  user?: JwtPayload
): Promise<StoryResponse> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user?.role === "contributor") {
    // Contributors may only read their own stories (any status).
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id)
      throw new ForbiddenError("Access denied");
  } else if (!user || (user.role !== "admin" && user.role !== "facilitator")) {
    // Viewers and the public (anonymous) may read published stories only.
    if (story.status === "draft") throw new NotFoundError("Story not found");
  }

  return toResponse(story);
}

export async function listStories(
  filters: StoryListFilters,
  user?: JwtPayload
) {
  const page = filters.page ?? 1;
  const limit = Math.min(filters.limit ?? 20, 100);

  const where: Record<string, unknown> = { deletedAt: null };

  if (filters.mine && user?.role === "contributor") {
    // Dashboard "My Stories" — contributor's own stories, all statuses
    const contributor = await getContributorForUser(user.sub);
    where["contributorId"] = contributor.id;
  } else if (!user || user.role === "contributor") {
    // Public feed or contributor browsing — exclude drafts
    where["status"] = { not: "draft" };
  }
  // Admin / facilitator / viewer: no automatic filter; respects filters.status below

  if (filters.status && user && user.role !== "contributor") where["status"] = filters.status;
  if (filters.sector) where["sector"] = filters.sector;
  if (filters.country) where["country"] = filters.country;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const w = where as any;
  const [stories, total] = await Promise.all([
    prisma.story.findMany({ where: w, skip: (page - 1) * limit, take: limit, orderBy: { createdAt: "desc" } }),
    prisma.story.count({ where: w }),
  ]);

  return {
    data: stories.map(toResponse),
    total,
    page,
    limit,
    hasMore: page * limit < total,
  };
}

export async function updateStory(
  storyId: string,
  body: UpdateStoryBody,
  user: JwtPayload
): Promise<StoryResponse> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role === "contributor") {
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id)
      throw new ForbiddenError("Access denied");
  }

  if (
    !EDITABLE_STATUSES.includes(story.status as StoryStatus) &&
    user.role === "contributor"
  ) {
    throw new BadRequestError(
      "Story can only be edited in draft status"
    );
  }

  const updated = await prisma.story.update({
    where: { id: storyId },
    data: {
      title: body.title,
      culturalPrinciple: body.culturalPrinciple,
      provenance: body.provenance,
      sector: body.sector as never,
      country: body.country,
      community: body.community,
      urbanRural: body.urbanRural as never,
      consentGiven: body.consentGiven,
      consentAt:
        body.consentGiven && !story.consentGiven ? new Date() : undefined,
    },
  });

  await logAudit({
    userId: user.sub,
    action: "story.updated",
    entityType: "story",
    entityId: storyId,
    oldValues: { status: story.status },
    newValues: body as object,
  });

  return toResponse(updated);
}

export async function submitStory(
  storyId: string,
  user: JwtPayload
): Promise<StoryResponse> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role === "contributor") {
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id)
      throw new ForbiddenError("Access denied");
  }

  if (story.status !== "draft") {
    throw new BadRequestError("Only draft stories can be submitted");
  }

  const updated = await prisma.story.update({
    where: { id: storyId },
    data: { status: "submitted", submittedAt: new Date() },
  });

  await logAudit({
    userId: user.sub,
    action: "story.submitted",
    entityType: "story",
    entityId: storyId,
    oldValues: { status: "draft" },
    newValues: { status: "submitted" },
  });

  return toResponse(updated);
}

export async function softDeleteStory(
  storyId: string,
  user: JwtPayload
): Promise<void> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role !== "admin")
    throw new ForbiddenError("Only admins can delete stories");

  await prisma.story.update({
    where: { id: storyId },
    data: { deletedAt: new Date() },
  });

  await logAudit({
    userId: user.sub,
    action: "story.deleted",
    entityType: "story",
    entityId: storyId,
  });
}

export async function archiveStory(storyId: string, userId: string): Promise<StoryResponse> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (!story.consentGiven) {
    throw new BadRequestError(
      "Cannot archive story: contributor consent is required"
    );
  }

  const extraction = await prisma.storyExtraction.findUnique({
    where: { storyId },
    select: { c2Consent: true },
  });

  if (!extraction?.c2Consent) {
    throw new BadRequestError(
      "Cannot archive story: extraction consent (c2_consent) is required"
    );
  }

  const updated = await prisma.story.update({
    where: { id: storyId },
    data: { status: "archived", archivedAt: new Date() },
  });

  await logAudit({
    userId,
    action: "story.archived",
    entityType: "story",
    entityId: storyId,
    newValues: { status: "archived" },
  });

  return toResponse(updated);
}

export async function transitionStatus(
  storyId: string,
  newStatus: StoryStatus,
  userId: string
): Promise<void> {
  const story = await prisma.story.findUniqueOrThrow({ where: { id: storyId } });

  await prisma.story.update({
    where: { id: storyId },
    data: { status: newStatus as never },
  });

  await logAudit({
    userId,
    action: "story.status_changed",
    entityType: "story",
    entityId: storyId,
    oldValues: { status: story.status },
    newValues: { status: newStatus },
  });
}

export async function getExtractionForStory(storyId: string, user: JwtPayload) {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role === "contributor") {
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id)
      throw new ForbiddenError("Access denied");
  }

  const [extraction, latestSession] = await Promise.all([
    prisma.storyExtraction.findUnique({ where: { storyId } }),
    prisma.agentSession.findFirst({
      where: { storyId, status: "completed" },
      orderBy: { completedAt: "desc" },
    }),
  ]);
  if (!extraction) return null;

  return {
    ...extraction,
    storyStatus: story.status,
    gateReasoning: (latestSession?.gateResults ?? null) as {
      namedPrinciple: { verdict: string; reasoning: string; confidence: number };
      replicableProblem: { verdict: string; reasoning: string; confidence: number };
      demonstrableOutcome: { verdict: string; reasoning: string; confidence: number };
      overallConfidence: number;
    } | null,
  };
}

// Public-facing analysis: the substantive 4S narrative only. Excludes gate
// verdicts / review reasoning / consent flags and PII (additional-credit
// contacts). Only returned for archived (published) stories, so in-review or
// rejected analyses are never exposed publicly. No auth required.
export async function getPublicAnalysisForStory(storyId: string) {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
    select: { status: true },
  });
  if (!story) throw new NotFoundError("Story not found");
  if (story.status !== "archived") return null;

  const analysis = await prisma.storyExtraction.findUnique({
    where: { storyId },
    select: {
      m1Discipline: true,
      m2Location: true,
      m3Sector: true,
      s1SpaceDescription: true,
      s2ProblemStatement: true,
      s2AcutelyFeltBy: true,
      st1CulturalPrinciple: true,
      st2Provenance: true,
      sol1WhatWasBuilt: true,
      sol2Outcome: true,
      sy1Replicable: true,
      sy1ReplicationConditions: true,
      sy2TransferableKnowledge: true,
    },
  });

  return analysis;
}

export async function getCounts() {
  const rows = await prisma.story.groupBy({
    by: ["sector"],
    where: { deletedAt: null, status: "archived" },
    _count: true,
  });
  const total = await prisma.story.count({ where: { deletedAt: null, status: "archived" } });
  const counts: Record<string, number> = { all: total };
  for (const row of rows) {
    if (row.sector) counts[row.sector] = row._count;
  }
  return counts;
}

export async function getDocumentUploadUrl(
  storyId: string,
  fileName: string,
  mimeType: string,
  user: JwtPayload
): Promise<{ uploadUrl: string; key: string }> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role === "contributor") {
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id) throw new ForbiddenError("Access denied");
    if (!EDITABLE_STATUSES.includes(story.status as StoryStatus)) {
      throw new BadRequestError("Story can only be edited in draft status");
    }
  }

  const safeFileName = fileName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const key = `documents/${storyId}/${Date.now()}-${safeFileName}`;
  const uploadUrl = await generateUploadUrl(key, mimeType);
  return { uploadUrl, key };
}

export async function uploadDocument(
  storyId: string,
  body: UploadDocumentBody,
  user: JwtPayload
): Promise<StoryResponse> {
  const story = await prisma.story.findFirst({
    where: { id: storyId, deletedAt: null },
  });
  if (!story) throw new NotFoundError("Story not found");

  if (user.role === "contributor") {
    const contributor = await getContributorForUser(user.sub);
    if (story.contributorId !== contributor.id)
      throw new ForbiddenError("Access denied");
    if (!EDITABLE_STATUSES.includes(story.status as StoryStatus)) {
      throw new BadRequestError("Story can only be edited in draft status");
    }
  }

  if (!body.key || !body.fileName) {
    throw new BadRequestError("key and fileName are required");
  }

  const buffer = await readFromS3(body.key);
  const mimeType = mimeFromFileName(body.fileName);
  const documentText = await extractTextFromFile(buffer, mimeType, body.fileName);

  if (!documentText) {
    throw new BadRequestError("Could not extract any text from the uploaded file");
  }

  const updated = await prisma.story.update({
    where: { id: storyId },
    data: { documentText, documentName: body.fileName },
  });

  // Auto-fill metadata from document — non-fatal if Bedrock fails
  let metadata: { title: string | null; sector: string | null; country: string | null } = {
    title: null,
    sector: null,
    country: null,
  };
  try {
    metadata = await extractStoryMetadata(documentText);
  } catch (err) {
    // Non-fatal: upload still succeeds, but log the real cause (e.g. Bedrock
    // AccessDenied) so a silent auto-fill failure is diagnosable.
    console.warn(
      JSON.stringify({
        event: "metadata_extraction_failed",
        storyId,
        error: err instanceof Error ? err.message : String(err),
      })
    );
  }

  const metadataFields: Record<string, unknown> = {};
  if (metadata.title) metadataFields["title"] = metadata.title;
  if (metadata.sector) metadataFields["sector"] = metadata.sector;
  if (metadata.country) metadataFields["country"] = metadata.country;

  const final =
    Object.keys(metadataFields).length > 0
      ? await prisma.story.update({ where: { id: storyId }, data: metadataFields as never })
      : updated;

  await logAudit({
    userId: user.sub,
    action: "story.document_uploaded",
    entityType: "story",
    entityId: storyId,
    newValues: { fileName: body.fileName, s3Key: body.key, autoFilled: metadataFields },
  });

  return toResponse(final);
}

export async function getComments(storyId: string) {
  return prisma.storyComment.findMany({
    where: { storyId },
    orderBy: { createdAt: "asc" },
    include: { user: { select: { id: true, fullName: true, role: true } } },
  });
}

export async function addComment(storyId: string, userId: string, body: string) {
  const story = await prisma.story.findFirst({ where: { id: storyId, deletedAt: null } });
  if (!story) throw new NotFoundError("Story not found");
  return prisma.storyComment.create({
    data: { storyId, userId, body },
    include: { user: { select: { id: true, fullName: true, role: true } } },
  });
}

export async function isLiked(storyId: string, userId: string) {
  const row = await prisma.storyLike.findUnique({ where: { storyId_userId: { storyId, userId } } });
  return { liked: !!row };
}

export async function isBookmarked(storyId: string, userId: string) {
  const row = await prisma.storyBookmark.findUnique({ where: { storyId_userId: { storyId, userId } } });
  return { bookmarked: !!row };
}

export async function likeStory(storyId: string, userId: string) {
  await prisma.storyLike.upsert({
    where: { storyId_userId: { storyId, userId } },
    create: { storyId, userId },
    update: {},
  });
}

export async function unlikeStory(storyId: string, userId: string) {
  await prisma.storyLike.deleteMany({ where: { storyId, userId } });
}

export async function bookmarkStory(storyId: string, userId: string) {
  await prisma.storyBookmark.upsert({
    where: { storyId_userId: { storyId, userId } },
    create: { storyId, userId },
    update: {},
  });
}

export async function unbookmarkStory(storyId: string, userId: string) {
  await prisma.storyBookmark.deleteMany({ where: { storyId, userId } });
}

export async function listBookmarks(userId: string) {
  const rows = await prisma.storyBookmark.findMany({
    where: { userId },
    include: { story: true },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((r) => r.story);
}
