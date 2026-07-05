import middy from "@middy/core";
import httpJsonBodyParser from "@middy/http-json-body-parser";
import type { APIGatewayProxyEventV2 } from "aws-lambda";
import { createRouter, buildRoute, ok, created } from "../router/router";
import { errorHandler } from "../middleware/errorHandler";
import { requestLogger } from "../middleware/requestLogger";
import { verifyAccessToken } from "../config/jwt";
import * as authService from "../services/authService";
import { BadRequestError, UnauthorizedError } from "../utils/apiError";
import type {
  AuthenticatedEvent,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  RefreshBody,
  ResetPasswordBody,
  VerifyEmailBody,
} from "../types";

function getIp(event: APIGatewayProxyEventV2): string | undefined {
  return event.requestContext.http.sourceIp;
}

function getUserAgent(event: APIGatewayProxyEventV2): string | undefined {
  return event.headers?.["user-agent"];
}

function requireAuth(event: APIGatewayProxyEventV2): AuthenticatedEvent {
  const authHeader =
    event.headers?.["authorization"] ?? event.headers?.["Authorization"];
  if (!authHeader?.startsWith("Bearer "))
    throw new UnauthorizedError("Missing Authorization header");
  const user = verifyAccessToken(authHeader.slice(7));
  (event as AuthenticatedEvent).user = user;
  return event as AuthenticatedEvent;
}

function getRefreshTokenFromCookie(event: APIGatewayProxyEventV2): string {
  const cookieHeader = event.headers?.["cookie"] ?? "";
  const match = cookieHeader.match(/refresh_token=([^;]+)/);
  if (!match?.[1]) throw new BadRequestError("Refresh token cookie missing");
  return match[1];
}

function refreshCookieHeader(token: string, ttlDays: number): string {
  const maxAge = ttlDays * 24 * 60 * 60;
  return `refresh_token=${token}; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}; Path=/`;
}

// ─── Route handlers ───────────────────────────────────────────────────────────

async function handleRegister(event: APIGatewayProxyEventV2) {
  const body = event.body as unknown as RegisterBody;
  const result = await authService.register(body, getIp(event), getUserAgent(event));
  return {
    ...created({ accessToken: result.accessToken, expiresIn: result.expiresIn }),
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": refreshCookieHeader(result.refreshToken, 30),
    },
  };
}

async function handleLogin(event: APIGatewayProxyEventV2) {
  const body = event.body as unknown as LoginBody;
  const result = await authService.login(body, getIp(event), getUserAgent(event));
  return {
    ...ok({ accessToken: result.accessToken, expiresIn: result.expiresIn }),
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": refreshCookieHeader(result.refreshToken, 30),
    },
  };
}

async function handleRefresh(event: APIGatewayProxyEventV2) {
  let rawToken: string;
  try {
    rawToken = getRefreshTokenFromCookie(event);
  } catch {
    const body = event.body as unknown as Partial<RefreshBody>;
    if (!body?.refreshToken) throw new BadRequestError("Refresh token required");
    rawToken = body.refreshToken;
  }
  const result = await authService.refresh(rawToken, getIp(event), getUserAgent(event));
  return {
    ...ok({ accessToken: result.accessToken, expiresIn: result.expiresIn }),
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": refreshCookieHeader(result.refreshToken, 30),
    },
  };
}

async function handleLogout(event: APIGatewayProxyEventV2) {
  const auth = requireAuth(event);
  let rawToken: string;
  try {
    rawToken = getRefreshTokenFromCookie(event);
  } catch {
    const body = event.body as unknown as Partial<RefreshBody>;
    if (!body?.refreshToken) throw new BadRequestError("Refresh token required");
    rawToken = body.refreshToken;
  }
  await authService.logout(rawToken, auth.user!.sub);
  return ok({ message: "Logged out" });
}

async function handleLogoutAll(event: APIGatewayProxyEventV2) {
  const auth = requireAuth(event);
  await authService.logoutAll(auth.user!.sub);
  return ok({ message: "All sessions terminated" });
}

async function handleMe(event: APIGatewayProxyEventV2) {
  const auth = requireAuth(event);
  return ok(auth.user);
}

async function handleVerifyEmail(event: APIGatewayProxyEventV2) {
  const body = event.body as unknown as VerifyEmailBody;
  await authService.verifyEmail(body.token);
  return ok({ message: "Email verified" });
}

async function handleForgotPassword(event: APIGatewayProxyEventV2) {
  const body = event.body as unknown as ForgotPasswordBody;
  await authService.generatePasswordResetToken(body);
  return ok({ message: "If that email exists, a reset link has been sent" });
}

async function handleResetPassword(event: APIGatewayProxyEventV2) {
  const body = event.body as unknown as ResetPasswordBody;
  await authService.resetPassword(body);
  return ok({ message: "Password reset successful" });
}

// ─── Router + Lambda handler ──────────────────────────────────────────────────

const router = createRouter([
  buildRoute("POST", "/auth/register", handleRegister),
  buildRoute("POST", "/auth/login", handleLogin),
  buildRoute("POST", "/auth/refresh", handleRefresh),
  buildRoute("POST", "/auth/logout", handleLogout),
  buildRoute("POST", "/auth/logout-all", handleLogoutAll),
  buildRoute("GET", "/auth/me", handleMe),
  buildRoute("POST", "/auth/verify-email", handleVerifyEmail),
  buildRoute("POST", "/auth/forgot-password", handleForgotPassword),
  buildRoute("POST", "/auth/reset-password", handleResetPassword),
]);

export const handler = middy(router)
  .use(requestLogger())
  .use(httpJsonBodyParser({ disableContentTypeError: true }))
  .use(errorHandler());
