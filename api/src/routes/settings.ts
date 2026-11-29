import { Router } from "express";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { requireAdmin } from "../lib/auth.js";
import { cached, clearCache } from "../lib/cache.js";
import { parse } from "../lib/http.js";

export const DEFAULT_SETTINGS = {
  storeName: "Orchard",
  tagline: "Apple devices. Curated.",
  /** International format, digits only, e.g. 201001234567 */
  whatsappNumber: "",
  currency: "EGP",
  phone: "",
  email: "",
  address: "",
  mapUrl: "",
  instagram: "",
  workingHours: "",
  heroTitle: "The latest iPhone.\nIn your hands today.",
  heroSubtitle: "New and certified pre-owned Apple devices — every unit inspected, every detail disclosed.",
  /** Uploaded hero banner (/uploads/...). Empty = the storefront's built-in default image. */
  heroImage: "",
  whatsappGreeting: "Hello! I'm interested in this item:",
};

const text = (max: number) => z.string().trim().max(max);

const settingsUpdateSchema = z
  .object({
    storeName: text(60).min(1),
    tagline: text(120),
    whatsappNumber: z
      .string()
      .trim()
      .transform((v) => v.replace(/[^\d]/g, ""))
      .pipe(z.string().max(20)),
    currency: text(8).min(1),
    phone: text(40),
    email: z.union([z.email(), z.literal("")]),
    address: text(240),
    mapUrl: z.union([z.url(), z.literal("")]),
    instagram: text(80),
    workingHours: text(160),
    heroTitle: text(160),
    heroSubtitle: text(300),
    heroImage: z.union([z.string().regex(/^\/uploads\/[\w.-]+$/), z.literal("")]),
    whatsappGreeting: text(200),
  })
  .partial();

export async function getSettings() {
  const row = await db().query.settings.findFirst();
  return { ...DEFAULT_SETTINGS, ...(row?.data ?? {}) };
}

export const settingsRouter = Router();

settingsRouter.get("/settings", async (_req, res) => {
  res.json(await cached("settings", getSettings));
});

settingsRouter.put("/admin/settings", requireAdmin, async (req, res) => {
  const dto = parse(settingsUpdateSchema, req.body);
  const data = { ...(await getSettings()), ...dto };
  await db()
    .insert(schema.settings)
    .values({ id: 1, data })
    .onConflictDoUpdate({ target: schema.settings.id, set: { data, updatedAt: new Date().toISOString() } });
  clearCache();
  res.json(data);
});
