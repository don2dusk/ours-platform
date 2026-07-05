import jwt from "jsonwebtoken";
import { env } from "./env";
import type { JwtPayload } from "../types";
import { UnauthorizedError } from "../utils/apiError";

const privateKey = Buffer.from(env.JWT_PRIVATE_KEY_BASE64, "base64").toString(
  "utf-8"
);
const publicKey = Buffer.from(env.JWT_PUBLIC_KEY_BASE64, "base64").toString(
  "utf-8"
);

export const jwtConfig = { privateKey, publicKey, accessTtl: env.JWT_ACCESS_TTL };

type SignPayload = Omit<JwtPayload, "iat" | "exp">;

export function signAccessToken(payload: SignPayload): string {
  return jwt.sign(payload, privateKey, {
    algorithm: "RS256",
    expiresIn: env.JWT_ACCESS_TTL as jwt.SignOptions["expiresIn"],
  });
}

export function verifyAccessToken(token: string): JwtPayload {
  try {
    return jwt.verify(token, publicKey, {
      algorithms: ["RS256"],
    }) as JwtPayload;
  } catch {
    throw new UnauthorizedError("Invalid or expired token");
  }
}
