import { asc, count, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../db/index.js";
import { CATEGORIES, type CatalogModelRow } from "../db/schema.js";
import { HttpError, notFound } from "../lib/http.js";
import { slugify } from "../lib/ids.js";
import { SEED_MODELS } from "./seed.js";

/**
 * The store's own Apple model catalog, kept in D1 (table catalog_models). The admin picks a model to prefill a
 * product's name, category, specs, storage/colour options and photos, and can add or edit models in Admin → Catalog.
 */

const { catalogModels, products } = schema;
const CATEGORY_ORDER = sql`case ${catalogModels.category} ${sql.raw(
  CATEGORIES.map((c, i) => `when '${c}' then ${i}`).join(" "),
)} end`;

const text = (max: number) => z.string().trim().max(max);

export const modelInputSchema = z.object({
  name: text(120).min(1),
  category: z.enum(CATEGORIES),
  released: text(60).nullish().transform((v) => v || null),
  storageOptions: z.array(text(20).min(1)).max(12).default([]),
  colors: z
    .array(
      z.object({
        name: text(60).min(1),
        hex: z
          .string()
          .regex(/^#[0-9a-fA-F]{6}$/)
          .optional()
          .or(z.literal("").transform(() => undefined)),
      }),
    )
    .max(20)
    .default([]),
  specs: z.array(z.object({ label: text(60).min(1), value: text(200).min(1) })).max(40).default([]),
  images: z.array(z.string().regex(/^\/uploads\/[\w.-]+$/)).max(20).default([]),
});
export const modelUpdateSchema = modelInputSchema.partial();
export type ModelInput = z.infer<typeof modelInputSchema>;

/** Same shape the admin used with the old external catalog. */
function toDevice(m: CatalogModelRow) {
  return {
    slug: m.slug,
    name: m.name,
    category: m.category,
    released: m.released ?? undefined,
    storageOptions: m.storageOptions,
    colors: m.colors,
    specs: m.specs,
    images: m.images,
    updatedAt: m.updatedAt,
  };
}

/** Loose name key used to match store products to catalog models ("Apple Watch Series 11" ~ "watch series 11"). */
export function nameKey(name: string) {
  return name
    .toLowerCase()
    .replace(/^apple\s+/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Every model, grouped by category, newest first. */
export async function listAll() {
  const rows = await db().select().from(catalogModels).orderBy(CATEGORY_ORDER, asc(catalogModels.name));
  return rows
    .sort(
      (a, b) =>
        CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) ||
        releasedOrder(b.released) - releasedOrder(a.released),
    )
    .map(toDevice);
}

export async function search(q = "", limit = 12) {
  const terms = q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  const rows = await db()
    .select({ slug: catalogModels.slug, name: catalogModels.name, images: catalogModels.images, released: catalogModels.released })
    .from(catalogModels);
  const words = (name: string) => name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // Terms typed in the same order as in the name ("16 pro" -> iPhone 16 Pro) rank above scattered matches
  // (MacBook Pro 16″), then newest first.
  const inOrder = (name: string) => {
    const w = words(name);
    return w.some((_, i) => terms.every((t, j) => w[i + j]?.startsWith(t))) ? 0 : 1;
  };
  // Every query term must start a word in the name, so "16 pro" doesn't match "iPad Pro (2016)".
  return rows
    .filter((d) => terms.every((t) => words(d.name).some((w) => w.startsWith(t))))
    .sort(
      (a, b) =>
        inOrder(a.name) - inOrder(b.name) ||
        releasedOrder(b.released) - releasedOrder(a.released) ||
        a.name.localeCompare(b.name),
    )
    .slice(0, limit)
    .map((d) => ({ slug: d.slug, name: d.name, image: d.images[0] ?? "" }));
}

function releasedOrder(released: string | null) {
  const t = released ? Date.parse(/^\d{4}$/.test(released) ? `${released}-01-01` : `1 ${released}`) : NaN;
  return Number.isNaN(t) ? 0 : t;
}

export async function device(slug: string) {
  const [row] = await db().select().from(catalogModels).where(eq(catalogModels.slug, slug));
  if (!row) throw notFound("Unknown model");
  return toDevice(row);
}

async function uniqueSlug(name: string) {
  const base = slugify(name) || "model";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const [taken] = await db().select({ slug: catalogModels.slug }).from(catalogModels).where(eq(catalogModels.slug, slug));
    if (!taken) return slug;
  }
}

export async function create(input: ModelInput) {
  const [dupe] = await db()
    .select({ slug: catalogModels.slug })
    .from(catalogModels)
    .where(sql`lower(${catalogModels.name}) = ${input.name.toLowerCase()}`);
  if (dupe) throw new HttpError(409, "A model with this name already exists");
  const [row] = await db()
    .insert(catalogModels)
    .values({ ...input, slug: await uniqueSlug(input.name) })
    .returning();
  return toDevice(row);
}

export async function update(slug: string, input: Partial<ModelInput>) {
  const values = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
  const [row] = Object.keys(values).length
    ? await db().update(catalogModels).set(values).where(eq(catalogModels.slug, slug)).returning()
    : await db().select().from(catalogModels).where(eq(catalogModels.slug, slug));
  if (!row) throw notFound("Unknown model");
  return toDevice(row);
}

export async function remove(slug: string) {
  const deleted = await db().delete(catalogModels).where(eq(catalogModels.slug, slug)).returning({ slug: catalogModels.slug });
  if (!deleted.length) throw notFound("Unknown model");
  return { ok: true };
}

/** Best catalog match for a store product name, e.g. "iPhone 13 pro" -> "iPhone 13 Pro". */
function matcher(models: { name: string }[]) {
  const keyed = models.map((m) => ({ model: m, key: nameKey(m.name) }));
  return (name: string) => {
    const key = nameKey(name);
    return (
      keyed.find((m) => m.key === key) ??
      keyed.find((m) => m.key.startsWith(`${key} `)) ??
      keyed.filter((m) => key.startsWith(`${m.key} `)).sort((a, b) => b.key.length - a.key.length)[0]
    )?.model;
  };
}

/** Copies a model's photos (and specs, when empty) onto every product that has no photos yet. */
export async function fillMissing() {
  const models = await db().select().from(catalogModels);
  const find = matcher(models);
  const targets = await db()
    .select({ id: products.id, name: products.name, specs: products.specs })
    .from(products)
    .where(sql`json_array_length(${products.images}) = 0`);

  const updated: string[] = [];
  const skipped: string[] = [];
  for (const product of targets) {
    const model = find(product.name) as CatalogModelRow | undefined;
    if (!model?.images.length) {
      skipped.push(product.name);
      continue;
    }
    await db()
      .update(products)
      .set({ images: model.images, ...(product.specs.length ? {} : { specs: model.specs }) })
      .where(eq(products.id, product.id));
    updated.push(product.name);
  }
  return { updated, skipped };
}

/**
 * Inserts the starter catalog when the table is empty. Each model borrows the photos of an existing product with the
 * same name, so the shop's current photos show up in the picker straight away.
 */
export async function seedIfEmpty() {
  const [{ models }] = await db().select({ models: count() }).from(catalogModels);
  if (models > 0) return;

  const withPhotos = await db()
    .select({ name: products.name, images: products.images })
    .from(products)
    .where(sql`json_array_length(${products.images}) > 0`);
  const photosFor = (name: string) => withPhotos.find((p) => nameKey(p.name) === nameKey(name))?.images ?? [];

  const rows = SEED_MODELS.map((m) => ({ ...m, slug: slugify(m.name), images: photosFor(m.name) }));
  // D1 allows 100 bound parameters per statement, so insert in small batches.
  for (let i = 0; i < rows.length; i += 8) {
    await db().insert(catalogModels).values(rows.slice(i, i + 8)).onConflictDoNothing();
  }
  console.log(`Seeded ${rows.length} catalog models`);
}
