import type { APIGatewayProxyEventV2 } from "aws-lambda";
import type { LambdaResponse } from "../types";

type Handler = (event: APIGatewayProxyEventV2) => Promise<LambdaResponse>;

interface Route {
  method: string;
  pattern: RegExp;
  paramKeys: string[];
  handler: Handler;
}

// Convert "/stories/:storyId/extract" → { pattern: /^\/stories\/([^/]+)\/extract$/, paramKeys: ["storyId"] }
export function buildRoute(
  method: string,
  path: string,
  handler: Handler
): Route {
  const paramKeys: string[] = [];
  const regexSource = path.replace(/:([^/]+)/g, (_, key: string) => {
    paramKeys.push(key);
    return "([^/]+)";
  });
  return {
    method: method.toUpperCase(),
    pattern: new RegExp(`^${regexSource}$`),
    paramKeys,
    handler,
  };
}

export function createRouter(routes: Route[]): Handler {
  return async (event: APIGatewayProxyEventV2): Promise<LambdaResponse> => {
    const method = event.requestContext.http.method.toUpperCase();
    const path = event.rawPath;

    // CORS preflight — API Gateway adds the actual CORS headers on top
    if (method === "OPTIONS") {
      return { statusCode: 200, body: "" };
    }

    for (const route of routes) {
      if (route.method !== method) continue;
      const match = path.match(route.pattern);
      if (!match) continue;

      event.pathParameters = Object.fromEntries(
        route.paramKeys.map((k, i) => [k, match[i + 1] ?? ""])
      );
      return route.handler(event);
    }

    return {
      statusCode: 404,
      body: JSON.stringify({ error: "Not Found" }),
      headers: { "Content-Type": "application/json" },
    };
  };
}

// Helpers for clean JSON responses
export function ok(data: unknown, statusCode = 200): LambdaResponse {
  return {
    statusCode,
    body: JSON.stringify(data),
    headers: { "Content-Type": "application/json" },
  };
}

export function created(data: unknown): LambdaResponse {
  return ok(data, 201);
}

export function accepted(data: unknown): LambdaResponse {
  return ok(data, 202);
}

export function noContent(): LambdaResponse {
  return { statusCode: 204, body: "" };
}
