import type { MiddlewareObj } from "@middy/core";
import { ForbiddenError, UnauthorizedError } from "../utils/apiError";
import type { AuthenticatedEvent, UserRole } from "../types";

export function authorize(roles: UserRole[]): MiddlewareObj<AuthenticatedEvent> {
  return {
    before: async (request) => {
      if (!request.event.user) {
        throw new UnauthorizedError("Not authenticated");
      }
      if (roles.length > 0 && !roles.includes(request.event.user.role)) {
        throw new ForbiddenError(
          `Access restricted to: ${roles.join(", ")}`
        );
      }
    },
  };
}
