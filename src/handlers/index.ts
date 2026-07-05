import type { APIGatewayProxyEventV2, Context, Callback } from "aws-lambda";
import { handler as authHandler } from "./auth";
import { handler as storiesHandler } from "./stories";
import { handler as contributorsHandler } from "./contributors";
import { handler as agentHandler } from "./agent";
import { handler as adminHandler } from "./admin";

type RoutedHandler = (
  event: APIGatewayProxyEventV2,
  context: Context
) => Promise<unknown>;

// Route prefix → handler mapping
const routes: Array<{ prefix: string; handler: RoutedHandler }> = [
  { prefix: "/auth/", handler: authHandler },
  { prefix: "/stories/", handler: storiesHandler },
  { prefix: "/contributors/", handler: contributorsHandler },
  { prefix: "/agent/", handler: agentHandler },
  { prefix: "/admin/", handler: adminHandler },
];

// Exact paths without trailing slash
const exactRoutes: Array<{ path: string; handler: RoutedHandler }> = [
  { path: "/auth", handler: authHandler },
  { path: "/stories", handler: storiesHandler },
  { path: "/contributors", handler: contributorsHandler },
  { path: "/admin/users", handler: adminHandler },
  { path: "/admin/audit-logs", handler: adminHandler },
];

export const handler = async (
  event: APIGatewayProxyEventV2,
  context: Context,
  _callback?: Callback
) => {
  // Short-circuit CORS preflight before any middleware chain runs
  if (event.requestContext.http.method === "OPTIONS") {
    return { statusCode: 200, body: "" };
  }

  const path = event.rawPath;

  // Check exact paths first
  for (const r of exactRoutes) {
    if (path === r.path) {
      return r.handler(event, context);
    }
  }

  // Then prefix-based routing
  for (const r of routes) {
    if (path.startsWith(r.prefix) || path === r.prefix.slice(0, -1)) {
      return r.handler(event, context);
    }
  }

  return {
    statusCode: 404,
    body: JSON.stringify({ error: "Not Found" }),
    headers: { "Content-Type": "application/json" },
  };
};
