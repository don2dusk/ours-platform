import middy from "@middy/core";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createRouter, buildRoute, ok } from "../router/router";
import { authenticate } from "../middleware/authenticate";
import { authorize } from "../middleware/authorize";
import { errorHandler } from "../middleware/errorHandler";
import { requestLogger } from "../middleware/requestLogger";
import { prisma } from "../config/database";
import { BadRequestError, NotFoundError } from "../utils/apiError";
import type {
  AuditLogFilters,
  AuthenticatedEvent,
  UpdateUserRoleBody,
  UpdateUserStatusBody,
  UserRole,
  UserStatus,
} from "../types";

// ─── Route handlers ───────────────────────────────────────────────────────────

async function handleListUsers(event: AuthenticatedEvent) {
  const q = event.queryStringParameters ?? {};
  const page = q["page"] ? Number(q["page"]) : 1;
  const limit = Math.min(q["limit"] ? Number(q["limit"]) : 20, 100);

  const users = await prisma.user.findMany({
    where: { deletedAt: null },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      status: true,
      emailVerifiedAt: true,
      lastLoginAt: true,
      createdAt: true,
    },
    skip: (page - 1) * limit,
    take: limit,
    orderBy: { createdAt: "desc" },
  });

  return ok(users);
}

async function handleUpdateUserRole(event: AuthenticatedEvent) {
  const userId = event.pathParameters?.["userId"];
  if (!userId) throw new BadRequestError("userId is required");
  const body = event.body as unknown as UpdateUserRoleBody;
  if (!body?.role) throw new BadRequestError("role is required");

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("User not found");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { role: body.role as UserRole as never },
    select: { id: true, email: true, role: true, status: true },
  });

  return ok(updated);
}

async function handleUpdateUserStatus(event: AuthenticatedEvent) {
  const userId = event.pathParameters?.["userId"];
  if (!userId) throw new BadRequestError("userId is required");
  const body = event.body as unknown as UpdateUserStatusBody;
  if (!body?.status) throw new BadRequestError("status is required");

  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new NotFoundError("User not found");

  const updated = await prisma.user.update({
    where: { id: userId },
    data: { status: body.status as UserStatus as never },
    select: { id: true, email: true, role: true, status: true },
  });

  return ok(updated);
}

async function handleGetAuditLogs(event: AuthenticatedEvent) {
  const q = event.queryStringParameters ?? {};
  const filters: AuditLogFilters = {
    userId: q["userId"],
    entityType: q["entityType"],
    entityId: q["entityId"],
    action: q["action"],
    from: q["from"],
    to: q["to"],
    page: q["page"] ? Number(q["page"]) : 1,
    limit: Math.min(q["limit"] ? Number(q["limit"]) : 50, 200),
  };

  const where: Record<string, unknown> = {};
  if (filters.userId) where["userId"] = filters.userId;
  if (filters.entityType) where["entityType"] = filters.entityType;
  if (filters.entityId) where["entityId"] = filters.entityId;
  if (filters.action) where["action"] = filters.action;
  if (filters.from || filters.to) {
    where["createdAt"] = {
      ...(filters.from ? { gte: new Date(filters.from) } : {}),
      ...(filters.to ? { lte: new Date(filters.to) } : {}),
    };
  }

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 50;

  const logs = await prisma.auditLog.findMany({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    where: where as any,
    orderBy: { createdAt: "desc" },
    skip: (page - 1) * limit,
    take: limit,
  });

  return ok(logs);
}

// ─── Router + Lambda handler ──────────────────────────────────────────────────

const toHandler = (h: (e: AuthenticatedEvent) => Promise<ReturnType<typeof ok>>) =>
  h as unknown as (e: APIGatewayProxyEventV2) => Promise<ReturnType<typeof ok>>;

const router = createRouter([
  buildRoute("GET", "/admin/users", toHandler(handleListUsers)),
  buildRoute("PUT", "/admin/users/:userId/role", toHandler(handleUpdateUserRole)),
  buildRoute("PATCH", "/admin/users/:userId/role", toHandler(handleUpdateUserRole)),
  buildRoute("PUT", "/admin/users/:userId/status", toHandler(handleUpdateUserStatus)),
  buildRoute("PATCH", "/admin/users/:userId/status", toHandler(handleUpdateUserStatus)),
  buildRoute("GET", "/admin/audit-logs", toHandler(handleGetAuditLogs)),
]);

export const handler = middy(router)
  .use(requestLogger())
  .use(httpJsonBodyParser({ disableContentTypeError: true }))
  .use(authenticate())
  .use(authorize(["admin"]))
  .use(errorHandler());
