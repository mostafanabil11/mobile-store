import { env, waitUntil } from "cloudflare:workers";
import { and, count, eq, gt, isNull, ne } from "drizzle-orm";
import { type Request, Router } from "express";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { type AuthedRequest, requireAdmin, startSession } from "../lib/auth.js";
import { AUTH_COOKIE } from "../lib/cookies.js";
import { type Email, sendEmail } from "../lib/email.js";
import { emailChangedEmail, passwordChangedEmail, resetPasswordEmail } from "../lib/email-templates.js";
import { badRequest, HttpError, parse, unauthorized } from "../lib/http.js";
import { newId } from "../lib/ids.js";
import { hashPassword, verifyPassword } from "../lib/password.js";
import { getSettings } from "./settings.js";

const email = z.email().trim().toLowerCase();
const newPassword = z.string().min(8, "Password must be at least 8 characters").max(200);

const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
const changePasswordSchema = z.object({ currentPassword: z.string().min(1), newPassword });
const updateProfileSchema = z.object({ name: z.string().trim().min(1).max(80).optional(), email: email.optional() });
const forgotSchema = z.object({ email });
const resetSchema = z.object({ token: z.string().min(20).max(200), newPassword });

const { admins, passwordResetTokens: resets } = schema;
const RESET_MINUTES = 30;
const MAX_RESETS_PER_HOUR = 3;

const toPublic = (a: { id: string; email: string; name: string }) => ({ id: a.id, email: a.email, name: a.name });
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const clientIp = (req: Request) =>
  req.headers["cf-connecting-ip"]?.toString() ?? req.headers["x-forwarded-for"]?.toString() ?? "local";
const siteUrl = () => (env.SITE_URL || "http://localhost:3000").replace(/\/$/, "");

/** 8 attempts per minute per IP, shared by login, forgot and reset. */
async function limit(req: Request, action: string) {
  const { success } = await env.LOGIN_LIMITER.limit({ key: `${action}:${clientIp(req)}` });
  if (!success) throw new HttpError(429, "Too many attempts. Try again in a minute.");
}

/** Sends in the background so the response doesn't wait for (or reveal anything through) the email provider. */
async function sendLater(build: (store: string) => Email) {
  const { storeName } = await getSettings();
  waitUntil(sendEmail(build(storeName), storeName));
}

export const authRouter = Router();

authRouter.post("/login", async (req, res) => {
  await limit(req, "login");
  const { email, password } = parse(loginSchema, req.body);
  const admin = await db().query.admins.findFirst({ where: eq(admins.email, email) });
  if (!admin || !(await verifyPassword(password, admin.passwordHash))) {
    throw unauthorized("Incorrect email or password");
  }
  const accessToken = await startSession(res, admin);
  res.json({ accessToken, admin: toPublic(admin) });
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE, { path: "/" });
  res.json({ ok: true });
});

/**
 * Emails a one-time reset link if the address belongs to an admin. The answer is the same either way, so the form
 * can't be used to find out which emails have accounts.
 */
authRouter.post("/forgot-password", async (req, res) => {
  await limit(req, "forgot");
  const { email } = parse(forgotSchema, req.body);
  const admin = await db().query.admins.findFirst({ where: eq(admins.email, email) });

  if (admin) {
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const [{ recent }] = await db()
      .select({ recent: count() })
      .from(resets)
      .where(and(eq(resets.adminId, admin.id), gt(resets.createdAt, hourAgo)));

    if (recent < MAX_RESETS_PER_HOUR) {
      const token = randomBytes(32).toString("base64url");
      // Only the newest link works.
      await db().delete(resets).where(and(eq(resets.adminId, admin.id), isNull(resets.usedAt)));
      await db()
        .insert(resets)
        .values({
          id: newId(),
          adminId: admin.id,
          tokenHash: hashToken(token),
          expiresAt: new Date(Date.now() + RESET_MINUTES * 60 * 1000).toISOString(),
        });
      const url = `${siteUrl()}/admin/reset-password?token=${token}`;
      await sendLater((store) => resetPasswordEmail(admin.email, store, url, RESET_MINUTES));
    }
  }
  res.json({ ok: true });
});

async function findValidReset(token: string) {
  const [row] = await db()
    .select({ id: resets.id, adminId: resets.adminId, email: admins.email })
    .from(resets)
    .innerJoin(admins, eq(admins.id, resets.adminId))
    .where(
      and(eq(resets.tokenHash, hashToken(token)), isNull(resets.usedAt), gt(resets.expiresAt, new Date().toISOString())),
    );
  return row;
}

const maskEmail = (e: string) => e.replace(/^(.{1,2})[^@]*(@.*)$/, (_, a: string, b: string) => `${a}•••${b}`);

/** Lets the reset page say "this link has expired" before the user types a new password. */
authRouter.get("/reset-password/:token", async (req, res) => {
  await limit(req, "reset");
  const row = await findValidReset(req.params.token);
  res.json(row ? { valid: true, email: maskEmail(row.email) } : { valid: false });
});

authRouter.post("/reset-password", async (req, res) => {
  await limit(req, "reset");
  const { token, newPassword } = parse(resetSchema, req.body);
  const row = await findValidReset(token);
  if (!row) throw badRequest("This reset link is invalid or has expired. Request a new one.");

  const changedAt = new Date();
  await db().batch([
    db()
      .update(admins)
      .set({ passwordHash: await hashPassword(newPassword), passwordChangedAt: changedAt.toISOString() })
      .where(eq(admins.id, row.adminId)),
    db().update(resets).set({ usedAt: changedAt.toISOString() }).where(eq(resets.id, row.id)),
    db().delete(resets).where(and(eq(resets.adminId, row.adminId), ne(resets.id, row.id))),
  ]);
  await sendLater((store) => passwordChangedEmail(row.email, store, `${siteUrl()}/admin/login`, changedAt));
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
  const before = await db().query.admins.findFirst({ where: eq(admins.id, id) });
  if (!before) throw unauthorized();
  if (dto.email && dto.email !== before.email) {
    const taken = await db().query.admins.findFirst({ where: and(eq(admins.email, dto.email), ne(admins.id, id)) });
    if (taken) throw new HttpError(409, "Email already in use");
  }
  const [admin] = Object.keys(dto).length ? await db().update(admins).set(dto).where(eq(admins.id, id)).returning() : [before];
  if (dto.email && dto.email !== before.email) {
    await sendLater((store) => emailChangedEmail(before.email, store, admin.email));
  }
  res.json(toPublic(admin));
});

authRouter.patch("/password", requireAdmin, async (req, res) => {
  const id = (req as AuthedRequest).admin.sub;
  const { currentPassword, newPassword } = parse(changePasswordSchema, req.body);
  const admin = await db().query.admins.findFirst({ where: eq(admins.id, id) });
  if (!admin) throw unauthorized();
  // 400, not 401: a typo here shouldn't sign the admin out.
  if (!(await verifyPassword(currentPassword, admin.passwordHash))) throw badRequest("Current password is incorrect");

  const changedAt = new Date();
  await db()
    .update(admins)
    .set({ passwordHash: await hashPassword(newPassword), passwordChangedAt: changedAt.toISOString() })
    .where(eq(admins.id, id));
  // Other devices are signed out; this one gets a fresh session.
  await startSession(res, admin);
  await sendLater((store) => passwordChangedEmail(admin.email, store, `${siteUrl()}/admin/login`, changedAt));
  res.json({ ok: true });
});
