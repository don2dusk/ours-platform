import type { MiddlewareObj } from "@middy/core";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { AuthenticatedEvent } from "../types";

const SENSITIVE_BODY_KEYS = new Set([
  "password", "newPassword", "currentPassword", "confirmPassword",
  "token", "accessToken", "refreshToken", "secret",
]);

function safeBodySummary(body: unknown): Record<string, unknown> | null {
  if (!body || typeof body !== "object") return null;
  const sanitized: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    sanitized[k] = SENSITIVE_BODY_KEYS.has(k) ? "[redacted]" : v;
  }
  return sanitized;
}

function log(level: "INFO" | "WARN" | "ERROR", data: Record<string, unknown>) {
  const entry = JSON.stringify({ level, ts: new Date().toISOString(), ...data });
  if (level === "ERROR") console.error(entry);
  else if (level === "WARN") console.warn(entry);
  else console.log(entry);
}

export function requestLogger(): MiddlewareObj<AuthenticatedEvent> {
  const startTimes = new WeakMap<object, number>();

  return {
    before: async (request) => {
      startTimes.set(request, Date.now());
      const event = request.event as APIGatewayProxyEventV2;
      const http = event.requestContext.http;

      log("INFO", {
        event: "request.start",
        requestId: event.requestContext.requestId,
        method: http.method,
        path: event.rawPath,
        query: event.rawQueryString || undefined,
        ip: http.sourceIp,
        userAgent: http.userAgent,
      });
    },

    after: async (request) => {
      const durationMs = Date.now() - (startTimes.get(request) ?? Date.now());
      const event = request.event as APIGatewayProxyEventV2 & { body?: unknown };
      const response = request.response as { statusCode?: number; body?: string } | undefined;
      const statusCode = response?.statusCode ?? 0;
      const userId = (request.event as AuthenticatedEvent).user?.sub;

      log(statusCode >= 500 ? "ERROR" : statusCode >= 400 ? "WARN" : "INFO", {
        event: "request.end",
        requestId: event.requestContext.requestId,
        method: event.requestContext.http.method,
        path: event.rawPath,
        statusCode,
        durationMs,
        userId,
        body: safeBodySummary(event.body),
        responseSize: response?.body ? Buffer.byteLength(response.body, "utf8") : 0,
      });
    },

    onError: async (request) => {
      const durationMs = Date.now() - (startTimes.get(request) ?? Date.now());
      const event = request.event as APIGatewayProxyEventV2;
      const err = request.error as Error | undefined;

      log("ERROR", {
        event: "request.unhandled_error",
        requestId: event.requestContext.requestId,
        method: event.requestContext.http.method,
        path: event.rawPath,
        error: err?.message ?? String(err),
        stack: err?.stack,
        durationMs,
      });

      // Re-throw so errorHandler can still convert it to a response
      throw request.error;
    },
  };
}
