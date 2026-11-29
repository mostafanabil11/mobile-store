import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import type { NextFunction, Request, Response } from "express";
import { jwtVerify, SignJWT } from "jose";
import { db, schema } from "../db/index.js";
import { AUTH_COOKIE, readCookie } from "./cookies.js";
import { unauthorized } from "./http.js";

export interface AdminTokenPayload {
  sub: string;
  email: string;
}

export type AuthedRequest = Request & { admin: AdminTokenPayload };

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

function secret() {
  if (!env.JWT_SECRET) throw new Error("JWT_SECRET is not set (wrangler secret put JWT_SECRET)");
  return new TextEncoder().encode(env.JWT_SECRET);
}

function signToken(payload: AdminTokenPayload) {
  return new SignJWT({ email: payload.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(env.JWT_EXPIRES_IN || "7d")
    .sign(secret());
}

/** Signs a session token and sets it as the httpOnly admin cookie. Returns the token. */
export async function startSession(res: Response, admin: { id: string; email: string }) {
  const token = await signToken({ sub: admin.id, email: admin.email });
  res.cookie(AUTH_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE !== "false",
    maxAge: WEEK_MS,
    path: "/",
  });
  return token;
}

/**
 * Protects admin routes. Accepts a Bearer token or the httpOnly admin cookie, and rejects sessions that started
 * before the admin's last password change (so a reset signs out every other device).
 */
export async function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  const token = header?.startsWith("Bearer ") ? header.slice(7) : readCookie(req.headers.cookie, AUTH_COOKIE);
  if (!token) throw unauthorized();

  let payload;
  try {
    ({ payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] }));
  } catch {
    throw unauthorized();
  }
  const [admin] = await db()
    .select({ id: schema.admins.id, email: schema.admins.email, changedAt: schema.admins.passwordChangedAt })
    .from(schema.admins)
    .where(eq(schema.admins.id, String(payload.sub)));
  if (!admin) throw unauthorized();
  if (admin.changedAt && (payload.iat ?? 0) < Math.floor(Date.parse(admin.changedAt) / 1000)) {
    throw unauthorized("Your session ended because the password was changed. Please sign in again.");
  }
  (req as AuthedRequest).admin = { sub: admin.id, email: admin.email };
  next();
}
