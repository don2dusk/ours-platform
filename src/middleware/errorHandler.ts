import type { MiddlewareObj } from "@middy/core";
import { ApiError } from "../utils/apiError";
import type { LambdaResponse } from "../types";
import type { APIGatewayProxyEventV2 } from "aws-lambda";

export function errorHandler(): MiddlewareObj {
  return {
    onError: async (request) => {
      const err = request.error;
      const event = request.event as APIGatewayProxyEventV2;
      const requestId = event?.requestContext?.requestId;
      const path = event?.rawPath;

      if (err instanceof ApiError) {
        const response = err.toLambdaResponse();
        console.warn(
          JSON.stringify({
            level: "WARN",
            ts: new Date().toISOString(),
            event: "request.api_error",
            requestId,
            path,
            statusCode: response.statusCode,
            error: err.message,
          })
        );
        return response;
      }

      console.error(
        JSON.stringify({
          level: "ERROR",
          ts: new Date().toISOString(),
          event: "request.unhandled_error",
          requestId,
          path,
          error: err instanceof Error ? err.message : String(err),
          stack: err instanceof Error ? err.stack : undefined,
        })
      );

      const response: LambdaResponse = {
        statusCode: 500,
        body: JSON.stringify({ error: "Internal Server Error" }),
        headers: { "Content-Type": "application/json" },
      };
      return response;
    },
  };
}
