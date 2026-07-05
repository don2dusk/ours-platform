import crypto from "crypto";
import bcrypt from "bcryptjs";
import { prisma } from "../config/database";
import { signAccessToken } from "../config/jwt";
import { env } from "../config/env";
import { logAudit } from "./auditService";
import {
  BadRequestError,
  ConflictError,
  UnauthorizedError,
} from "../utils/apiError";
import type {
  AuthTokenResponse,
  ForgotPasswordBody,
  LoginBody,
  RegisterBody,
  ResetPasswordBody,
  UserRole,
} from "../types";

const BCRYPT_ROUNDS = 12;

function hashToken(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex");
}

async function issueRefreshToken(
  userId: string,
  ipAddress?: string,
  userAgent?: string
): Promise<string> {
  const raw = crypto.randomBytes(64).toString("hex");
  const tokenHash = hashToken(raw);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_TTL_DAYS);

  await prisma.refreshToken.create({
    data: { userId, tokenHash, expiresAt, ipAddress, userAgent },
  });

  return raw;
}

function buildTokenResponse(
  userId: string,
  role: UserRole,
  email: string,
  refreshToken: string
): AuthTokenResponse {
  const accessToken = signAccessToken({ sub: userId, role, email });
  return { accessToken, refreshToken, expiresIn: 900 };
}

export async function register(
  body: RegisterBody,
  ip?: string,
  userAgent?: string
): Promise<AuthTokenResponse> {
  const existing = await prisma.user.findUnique({
    where: { email: body.email },
  });
  if (existing) throw new ConflictError("Email already in use");

  const passwordHash = await bcrypt.hash(body.password, BCRYPT_ROUNDS);

  const user = await prisma.$transaction(async (tx) => {
    const u = await tx.user.create({
      data: {
        email: body.email,
        passwordHash,
        fullName: body.fullName,
        role: "contributor",
        status: "active",
      },
    });
    await tx.contributor.create({
      data: {
        userId: u.id,
        discipline: body.discipline,
        yearsOfPractice: body.yearsOfPractice,
        country: body.country,
        community: body.community,
      },
    });
    return u;
  });

  const refreshToken = await issueRefreshToken(user.id, ip, userAgent);

  await logAudit({
    userId: user.id,
    action: "user.registered",
    entityType: "user",
    entityId: user.id,
    ipAddress: ip,
    userAgent,
  });

  return buildTokenResponse(user.id, user.role as UserRole, user.email, refreshToken);
}

export async function login(
  body: LoginBody,
  ip?: string,
  userAgent?: string
): Promise<AuthTokenResponse> {
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  if (!user) throw new UnauthorizedError("Invalid email or password");
  if (user.status === "suspended")
    throw new UnauthorizedError("Account suspended");

  const valid = await bcrypt.compare(body.password, user.passwordHash);
  if (!valid) throw new UnauthorizedError("Invalid email or password");

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  const refreshToken = await issueRefreshToken(user.id, ip, userAgent);

  await logAudit({
    userId: user.id,
    action: "user.login",
    entityType: "user",
    entityId: user.id,
    ipAddress: ip,
    userAgent,
  });

  return buildTokenResponse(user.id, user.role as UserRole, user.email, refreshToken);
}

export async function refresh(
  rawToken: string,
  ip?: string,
  userAgent?: string
): Promise<AuthTokenResponse> {
  const tokenHash = hashToken(rawToken);
  const stored = await prisma.refreshToken.findUnique({ where: { tokenHash } });

  if (!stored || stored.expiresAt < new Date()) {
    throw new UnauthorizedError("Refresh token invalid or expired");
  }

  // Reuse detection: token was already rotated
  if (stored.revokedAt !== null) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId },
      data: { revokedAt: new Date() },
    });
    await logAudit({
      userId: stored.userId,
      action: "user.token_reuse_detected",
      entityType: "user",
      entityId: stored.userId,
      ipAddress: ip,
    });
    throw new UnauthorizedError(
      "Refresh token reuse detected. Please log in again."
    );
  }

  // Rotate: revoke old, issue new
  const newRaw = crypto.randomBytes(64).toString("hex");
  const newHash = hashToken(newRaw);
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + env.REFRESH_TOKEN_TTL_DAYS);

  await prisma.$transaction([
    prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date(), replacedBy: stored.id },
    }),
    prisma.refreshToken.create({
      data: {
        userId: stored.userId,
        tokenHash: newHash,
        expiresAt,
        ipAddress: ip,
        userAgent,
      },
    }),
  ]);

  const user = await prisma.user.findUniqueOrThrow({
    where: { id: stored.userId },
  });

  await logAudit({
    userId: user.id,
    action: "user.token_refreshed",
    entityType: "user",
    entityId: user.id,
    ipAddress: ip,
  });

  return buildTokenResponse(user.id, user.role as UserRole, user.email, newRaw);
}

export async function logout(rawToken: string, userId: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  await prisma.refreshToken.updateMany({
    where: { tokenHash, userId },
    data: { revokedAt: new Date() },
  });
  await logAudit({
    userId,
    action: "user.logout",
    entityType: "user",
    entityId: userId,
  });
}

export async function logoutAll(userId: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await logAudit({
    userId,
    action: "user.logout_all",
    entityType: "user",
    entityId: userId,
  });
}

export async function generateVerifyEmailToken(userId: string): Promise<void> {
  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(raw);
  const exp = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24h

  await prisma.user.update({
    where: { id: userId },
    data: { emailVerifyToken: tokenHash, emailVerifyTokenExp: exp },
  });

  // TODO: send email with raw token via SES
  console.log(`[Auth] Email verify token for ${userId}:`, raw);
}

export async function verifyEmail(rawToken: string): Promise<void> {
  const tokenHash = hashToken(rawToken);
  const user = await prisma.user.findFirst({
    where: {
      emailVerifyToken: tokenHash,
      emailVerifyTokenExp: { gt: new Date() },
    },
  });
  if (!user) throw new BadRequestError("Invalid or expired verification token");

  await prisma.user.update({
    where: { id: user.id },
    data: {
      emailVerifiedAt: new Date(),
      emailVerifyToken: null,
      emailVerifyTokenExp: null,
    },
  });
}

export async function generatePasswordResetToken(
  body: ForgotPasswordBody
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  // Never reveal whether email exists
  if (!user) return;

  const raw = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(raw);
  const exp = new Date(Date.now() + 60 * 60 * 1000); // 1h

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordResetToken: tokenHash, passwordResetTokenExp: exp },
  });

  // TODO: send email with raw token via SES
  console.log(`[Auth] Password reset token for ${user.email}:`, raw);
}

export async function resetPassword(body: ResetPasswordBody): Promise<void> {
  const tokenHash = hashToken(body.token);
  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: tokenHash,
      passwordResetTokenExp: { gt: new Date() },
    },
  });
  if (!user) throw new BadRequestError("Invalid or expired reset token");

  const passwordHash = await bcrypt.hash(body.newPassword, BCRYPT_ROUNDS);

  await prisma.$transaction([
    prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash,
        passwordResetToken: null,
        passwordResetTokenExp: null,
      },
    }),
    prisma.refreshToken.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);

  await logAudit({
    userId: user.id,
    action: "user.password_reset",
    entityType: "user",
    entityId: user.id,
  });
}
