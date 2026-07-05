import middy from "@middy/core";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createRouter, buildRoute, ok, created, noContent } from "../router/router";
import { authenticate } from "../middleware/authenticate";
import { errorHandler } from "../middleware/errorHandler";
import { requestLogger } from "../middleware/requestLogger";
import * as storyService from "../services/storyService";
import { BadRequestError, UnauthorizedError } from "../utils/apiError";
import type {
  AuthenticatedEvent,
  CreateStoryBody,
  StoryListFilters,
  StoryStatus,
  UpdateStoryBody,
  UploadDocumentBody,
} from "../types";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function requireUser(event: AuthenticatedEvent) {
  if (!event.user) throw new UnauthorizedError("Authentication required");
  return event.user;
}

// ─── Route handlers ───────────────────────────────────────────────────────────

async function handleGetCounts() {
  const counts = await storyService.getCounts();
  return ok(counts);
}

async function handleListBookmarks(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const stories = await storyService.listBookmarks(user.sub);
  return ok(stories);
}

async function handleCreateStory(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const body = event.body as unknown as CreateStoryBody;
  const story = await storyService.createStory(body, user);
  return created(story);
}

async function handleListStories(event: AuthenticatedEvent) {
  const q = event.queryStringParameters ?? {};
  const filters: StoryListFilters = {
    status: q["status"] as StoryStatus | undefined,
    sector: q["sector"] as StoryListFilters["sector"],
    country: q["country"],
    page: q["page"] ? Number(q["page"]) : undefined,
    limit: q["limit"] ? Number(q["limit"]) : undefined,
    mine: q["mine"] === "true",
  };
  const stories = await storyService.listStories(filters, event.user);
  return ok(stories);
}

async function handleGetStory(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const story = await storyService.getStory(storyId, event.user);
  return ok(story);
}

async function handleUpdateStory(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const body = event.body as unknown as UpdateStoryBody;
  const story = await storyService.updateStory(storyId, body, event.user!);
  return ok(story);
}

async function handleSubmitStory(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const story = await storyService.submitStory(storyId, event.user!);
  return ok(story);
}

async function handleDeleteStory(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  await storyService.softDeleteStory(storyId, event.user!);
  return noContent();
}

async function handleGetExtraction(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const extraction = await storyService.getExtractionForStory(storyId, event.user!);
  return ok(extraction);
}

async function handleGetAnalysis(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const analysis = await storyService.getPublicAnalysisForStory(storyId);
  return ok(analysis);
}

async function handleArchiveStory(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const story = await storyService.archiveStory(storyId, event.user!.sub);
  return ok(story);
}

async function handleGetUploadUrl(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const q = event.queryStringParameters ?? {};
  const fileName = q["fileName"];
  if (!fileName) throw new BadRequestError("fileName query param is required");
  const mimeType = q["mimeType"] || "application/octet-stream";
  const result = await storyService.getDocumentUploadUrl(storyId, fileName, mimeType, event.user!);
  return ok(result);
}

async function handleUploadDocument(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const body = event.body as unknown as UploadDocumentBody;
  const story = await storyService.uploadDocument(storyId, body, event.user!);
  return ok(story);
}

async function handleGetComments(event: AuthenticatedEvent) {
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const comments = await storyService.getComments(storyId);
  return ok(comments);
}

async function handlePostComment(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const { body } = event.body as unknown as { body: string };
  if (!body?.trim()) throw new BadRequestError("Comment body is required");
  const comment = await storyService.addComment(storyId, user.sub, body);
  return created(comment);
}

async function handleGetLiked(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const result = await storyService.isLiked(storyId, user.sub);
  return ok(result);
}

async function handleGetBookmarked(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  const result = await storyService.isBookmarked(storyId, user.sub);
  return ok(result);
}

async function handleLike(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  await storyService.likeStory(storyId, user.sub);
  return noContent();
}

async function handleUnlike(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  await storyService.unlikeStory(storyId, user.sub);
  return noContent();
}

async function handleBookmark(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  await storyService.bookmarkStory(storyId, user.sub);
  return noContent();
}

async function handleUnbookmark(event: AuthenticatedEvent) {
  const user = requireUser(event);
  const storyId = event.pathParameters?.["storyId"];
  if (!storyId) throw new BadRequestError("storyId is required");
  await storyService.unbookmarkStory(storyId, user.sub);
  return noContent();
}

// ─── Router ───────────────────────────────────────────────────────────────────
// IMPORTANT: specific paths (/counts, /bookmarks) must come before /:storyId

type H = (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>;

const router = createRouter([
  buildRoute("GET",    "/stories/counts",                  handleGetCounts as H),
  buildRoute("GET",    "/stories/bookmarks",               handleListBookmarks as H),
  buildRoute("GET",    "/stories",                         handleListStories as H),
  buildRoute("POST",   "/stories",                         handleCreateStory as H),
  buildRoute("GET",    "/stories/:storyId",                handleGetStory as H),
  buildRoute("PUT",    "/stories/:storyId",                handleUpdateStory as H),
  buildRoute("PATCH",  "/stories/:storyId",                handleUpdateStory as H),
  buildRoute("DELETE", "/stories/:storyId",                handleDeleteStory as H),
  buildRoute("POST",   "/stories/:storyId/submit",         handleSubmitStory as H),
  buildRoute("POST",   "/stories/:storyId/archive",        handleArchiveStory as H),
  buildRoute("GET",    "/stories/:storyId/extraction",     handleGetExtraction as H),
  buildRoute("GET",    "/stories/:storyId/analysis",       handleGetAnalysis as H),
  buildRoute("GET",    "/stories/:storyId/upload-url",       handleGetUploadUrl as H),
  buildRoute("POST",   "/stories/:storyId/upload-document", handleUploadDocument as H),
  buildRoute("GET",    "/stories/:storyId/comments",       handleGetComments as H),
  buildRoute("POST",   "/stories/:storyId/comments",       handlePostComment as H),
  buildRoute("POST",   "/stories/:storyId/like",           handleLike as H),
  buildRoute("DELETE", "/stories/:storyId/like",           handleUnlike as H),
  buildRoute("GET",    "/stories/:storyId/liked",          handleGetLiked as H),
  buildRoute("POST",   "/stories/:storyId/bookmark",       handleBookmark as H),
  buildRoute("DELETE", "/stories/:storyId/bookmark",       handleUnbookmark as H),
  buildRoute("GET",    "/stories/:storyId/bookmarked",     handleGetBookmarked as H),
]);

export const handler = middy(router)
  .use(requestLogger())
  .use(httpJsonBodyParser({ disableContentTypeError: true }))
  .use(authenticate())
  .use(errorHandler());
