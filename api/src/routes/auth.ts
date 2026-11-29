import { env } from "cloudflare:workers";
import { and, eq, ne } from "drizzle-orm";
import { Router } from "express";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { type AuthedRequest, requireAdmin, signToken } from "../lib/auth.js";
import { AUTH_COOKIE } from "../lib/cookies.js";
import { HttpError, parse, unauthorized } from "../lib/http.js";
import { hashPassword, verifyPassword } from "../lib/password.js";

const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1).max(200),
});
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(8).max(200),
});
const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  email: z.email().trim().toLowerCase().optional(),
});

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const { admins } = schema;
const toPublic = (a: { id: string; email: string; name: string }) => ({ id: a.id, email: a.email, name: a.name });

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  const ip = req.headers["cf-connecting-ip"]?.toString() ?? req.headers["x-forwarded-for"]?.toString() ?? "local";
  const { success } = await env.LOGIN_LIMITER.limit({ key: ip });
  if (!success) throw new HttpError(429, "Too many login attempts. Try again in a minute.");

  const { email, password } = parse(loginSchema, req.body);
  const admin = await db().query.admins.findFirst({ where: eq(admins.email, email) });
  if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
    throw unauthorized("Incorrect email or password");
  }
  const accessToken = await signToken({ sub: admin.id, email: admin.email });
  res.cookie(AUTH_COOKIE, accessToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.COOKIE_SECURE !== "false",
    maxAge: WEEK_MS,
    path: "/",
  });
  res.json({ accessToken, admin: toPublic(admin) });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { path: "/" });
  res.json({ ok: true });
});

authRouter.get("/me", requireAdmin, async (req, res) => {
  const admin = await db().query.admins.findFirst({ where: eq(admins.id, (req as AuthedRequest).admin.sub) });
  if (!admin) throw unauthorized();
  res.json(toPublic(admin));
});

authRouter.patch("/me", requireAdmin, async (req, res) => {
  const id = (req as AuthedRequest).admin.sub;
  const dto = parse(updateProfileSchema, req.body);
  if (dto.email) {
    const taken = await db().query.admins.findFirst({ where: and(eq(admins.email, dto.email), ne(admins.id, id)) });
    if (taken) throw new HttpError(409, "Email already in use");
  }
  const [admin] = Object.keys(dto).length
    ? await db().update(admins).set(dto).where(eq(admins.id, id)).returning()
    : await db().select().from(admins).where(eq(admins.id, id));
  if (!admin) throw unauthorized();
  res.json(toPublic(admin));
});

authRouter.patch("/password", requireAdmin, async (req, res) => {
  const id = (req as AuthedRequest).admin.sub;
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
  const admin = await db().query.admins.findFirst({ where: eq(admins.id, id) });
  if (!admin || !(await verifyPassword(currentPassword, admin.passwordHash))) {
    throw unauthorized("Current password is incorrect");
  }
  await db().update(admins).set({ passwordHash: await hashPassword(newPassword) }).where(eq(admins.id, id));
  res.json({ ok: true });
});
