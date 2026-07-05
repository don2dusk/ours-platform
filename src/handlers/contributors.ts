import middy from "@middy/core";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createRouter, buildRoute, ok } from "../router/router";
import { authenticate } from "../middleware/authenticate";
import { errorHandler } from "../middleware/errorHandler";
import { requestLogger } from "../middleware/requestLogger";
import * as contributorService from "../services/contributorService";
import { BadRequestError, UnauthorizedError } from "../utils/apiError";
import type { AuthenticatedEvent, UpdateContributorBody } from "../types";

async function handleGetMe(event: AuthenticatedEvent) {
  const profile = await contributorService.getProfileByUserId(event.user!.sub);
  return ok(profile);
}

async function handleUpdateMe(event: AuthenticatedEvent) {
  const body = event.body as unknown as UpdateContributorBody;
  const updated = await contributorService.updateProfile(event.user!.sub, body);
  return ok(updated);
}

async function handleGetById(event: APIGatewayProxyEventV2) {
  const contributorId = event.pathParameters?.["contributorId"];
  if (!contributorId) throw new BadRequestError("contributorId is required");
  const profile = await contributorService.getProfileById(contributorId);
  return ok(profile);
}

// Wrapper to apply authenticate only to /me routes
async function handleAuthRoute(event: AuthenticatedEvent) {
  if (!event.user) throw new UnauthorizedError("Not authenticated");
  const method = event.requestContext.http.method.toUpperCase();
  if (method === "GET") return handleGetMe(event);
  if (method === "PATCH" || method === "PUT") return handleUpdateMe(event);
  return { statusCode: 405, body: JSON.stringify({ error: "Method Not Allowed" }) };
}

const router = createRouter([
  buildRoute("GET", "/contributors/me", handleAuthRoute as (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>),
  buildRoute("PATCH", "/contributors/me", handleAuthRoute as (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>),
  buildRoute("PUT", "/contributors/me", handleAuthRoute as (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>),
  buildRoute("GET", "/contributors/:contributorId", handleGetById),
]);

export const handler = middy(router)
  .use(requestLogger())
  .use(httpJsonBodyParser({ disableContentTypeError: true }))
  .use(authenticate())
  .use(errorHandler());
