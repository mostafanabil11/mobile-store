import { env } from "cloudflare:workers";
import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";
import { AUTH_COOKIE, readCookie } from "./cookies.js";
import { unauthorized } from "./http.js";

export interface AdminTokenPayload {
  sub: string;
  email: string;
}

export type AuthedRequest = Request & { admin: AdminTokenPayload };

function secret() {
  if (!env.JWT_SECRET) throw new Error("JWT_SECRET is not set (wrangler secret put JWT_SECRET)");
  return new TextEncoder().encode(env.JWT_SECRET);
}

export function signToken(payload: AdminTokenPayload) {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN || "7d")
    .sign(secret());
}

/** Protects admin routes. Accepts a Bearer token or the httpOnly admin cookie. */
export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : readCookie(req.headers.cookie, AUTH_COOKIE);
  if (!token) throw unauthorized();
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    (req as AuthedRequest).admin = { sub: String(payload.sub), email: String(payload.email) };
  } catch {
    throw unauthorized();
  }
  next();
}
