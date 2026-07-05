import type { MiddlewareObj } from "@middy/core";
import { verifyAccessToken } from "../config/jwt";
import { UnauthorizedError } from "../utils/apiError";
import type { AuthenticatedEvent } from "../types";

// Soft middleware: attaches event.user when a valid Bearer token is present.
// Does NOT throw when the header is absent — route handlers call requireUser()
// themselves when authentication is actually required.
export function authenticate(): MiddlewareObj<AuthenticatedEvent> {
  return {
    before: async (request) => {
      const authHeader =
        request.event.headers?.["authorization"] ??
        request.event.headers?.["Authorization"];

      if (!authHeader?.startsWith("Bearer ")) {
        request.event.user = undefined;
        return;
      }

      const token = authHeader.slice(7);
      try {
        request.event.user = verifyAccessToken(token);
      } catch {
        throw new UnauthorizedError("Invalid or expired token");
      }
    },
  };
}
