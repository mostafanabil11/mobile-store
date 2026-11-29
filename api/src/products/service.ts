import { and, asc, count, desc, eq, gte, inArray, isNotNull, lte, max, min, ne, or, sql, type SQL } from "drizzle-orm";
import { db, schema } from "../db/index.js";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import type { ProductRow, Status } from "../db/schema.js";
import { notFound } from "../lib/http.js";
import { newId, slugify, uniqueSuffix } from "../lib/ids.js";
import type { AdminListQuery, ListQuery, ProductInput, ProductUpdate } from "./schemas.js";

const { products } = schema;
const PUBLIC_STATUSES: Status[] = ["available", "reserved"];
const isPublic = inArray(products.status, PUBLIC_STATUSES);

const SORTS: Record<ListQuery["sort"], SQL[]> = {
  newest: [desc(products.featured), desc(products.createdAt)],
  "price-asc": [asc(products.price), desc(products.createdAt)],
  "price-desc": [desc(products.price), desc(products.createdAt)],
};

/** Same JSON shape the MongoDB API returned: empty optional fields are left out. */
export function serialize(p: ProductRow) {
  return Object.fromEntries(Object.entries(p).filter(([, v]) => v !== null)) as Partial<ProductRow> & {
    id: string;
  };
}

const like = (column: AnySQLiteColumn, term: string) =>
  sql`${column} LIKE ${`%${term.replace(/[\\%_]/g, "\\$&")}%`} ESCAPE '\\'`;

async function list(query: ListQuery, base?: SQL) {
  const where: (SQL | undefined)[] = [base];
  if (query.category) where.push(eq(products.category, query.category));
  if (query.condition) where.push(eq(products.condition, query.condition));
  if (query.storage) where.push(eq(products.storage, query.storage));
  if (query.featured !== undefined) where.push(eq(products.featured, query.featured));
  if (query.minPrice !== undefined) where.push(gte(products.price, query.minPrice));
  if (query.maxPrice !== undefined) where.push(lte(products.price, query.maxPrice));
  if (query.q) {
    const q = query.q;
    where.push(or(like(products.name, q), like(products.color, q), like(products.storage, q), like(products.description, q)));
  }
  const filter = and(...where);

  const [items, [{ total }]] = await Promise.all([
    db()
      .select()
      .from(products)
      .where(filter)
      .orderBy(...SORTS[query.sort])
      .limit(query.limit)
      .offset((query.page - 1) * query.limit),
    db().select({ total: count() }).from(products).where(filter),
  ]);
  return {
    items: items.map(serialize),
    total,
    page: query.page,
    limit: query.limit,
    pages: Math.max(1, Math.ceil(total / query.limit)),
  };
}

export const listPublic = (query: ListQuery) => list(query, isPublic);

export function listAdmin({ status, ...query }: AdminListQuery) {
  return list(query, status ? eq(products.status, status) : undefined);
}

export async function findPublicBySlug(slug: string) {
  const [product] = await db().select().from(products).where(and(eq(products.slug, slug), isPublic));
  if (!product) throw notFound("Product not found");
  return serialize(product);
}

export async function related(slug: string, limit = 4) {
  const [product] = await db().select({ category: products.category }).from(products).where(eq(products.slug, slug));
  if (!product) return [];
  const items = await db()
    .select()
    .from(products)
    .where(and(eq(products.category, product.category), ne(products.slug, slug), eq(products.status, "available")))
    .orderBy(desc(products.featured), desc(products.createdAt))
    .limit(limit);
  return items.map(serialize);
}

function parseStorage(value: string) {
  const n = parseFloat(value);
  if (Number.isNaN(n)) return Number.MAX_SAFE_INTEGER;
  return /tb/i.test(value) ? n * 1024 : n;
}

export async function facets() {
  const [categories, conditions, storages, [price]] = await Promise.all([
    db()
      .select({ key: products.category, count: count(), min: min(products.price) })
      .from(products)
      .where(isPublic)
      .groupBy(products.category),
    db().select({ key: products.condition, count: count() }).from(products).where(isPublic).groupBy(products.condition),
    db()
      .selectDistinct({ storage: products.storage })
      .from(products)
      .where(and(isPublic, isNotNull(products.storage))),
    db().select({ min: min(products.price), max: max(products.price) }).from(products).where(isPublic),
  ]);
  return {
    categories: Object.fromEntries(categories.map((r) => [r.key, r.count])),
    /** Lowest listed price per category, for "from EGP …" labels. */
    categoryFrom: Object.fromEntries(categories.map((r) => [r.key, r.min])),
    conditions: Object.fromEntries(conditions.map((r) => [r.key, r.count])),
    storages: storages
      .map((r) => r.storage)
      .filter((s): s is string => !!s)
      .sort((a, b) => parseStorage(a) - parseStorage(b)),
    price: { min: price?.min ?? 0, max: price?.max ?? 0 },
  };
}

export async function findById(id: string) {
  const [product] = await db().select().from(products).where(eq(products.id, id));
  if (!product) throw notFound("Product not found");
  return serialize(product);
}

function normalize<T extends Partial<ProductInput>>(input: T): T {
  // Battery health is only meaningful for used/open-box devices.
  if (input.condition === "new") return { ...input, batteryHealth: null };
  return input;
}

/** Drops undefined keys so a partial update only touches the fields it sent (null clears a field). */
function defined<T extends Record<string, unknown>>(input: T) {
  return Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)) as T;
}

export async function create(input: ProductInput) {
  const slug = `${slugify(input.name, input.storage, input.color, input.condition)}-${uniqueSuffix()}`;
  const [product] = await db()
    .insert(products)
    .values({ ...defined(normalize(input)), id: newId(), slug })
    .returning();
  return serialize(product);
}

export async function update(id: string, input: ProductUpdate) {
  const values = defined(normalize(input));
  const [product] = Object.keys(values).length
    ? await db().update(products).set(values).where(eq(products.id, id)).returning()
    : await db().select().from(products).where(eq(products.id, id));
  if (!product) throw notFound("Product not found");
  return serialize(product);
}

export async function remove(id: string) {
  const deleted = await db().delete(products).where(eq(products.id, id)).returning({ id: products.id });
  if (!deleted.length) throw notFound("Product not found");
  return { ok: true };
}

export async function stats() {
  const [byStatus, byCategory, [value], recent] = await Promise.all([
    db().select({ key: products.status, count: count() }).from(products).groupBy(products.status),
    db().select({ key: products.category, count: count() }).from(products).where(isPublic).groupBy(products.category),
    db()
      .select({ total: sql<number>`coalesce(sum(${products.price} * max(${products.quantity}, 1)), 0)` })
      .from(products)
      .where(eq(products.status, "available")),
    db().select().from(products).orderBy(desc(products.updatedAt)).limit(6),
  ]);
  const statusMap = Object.fromEntries(byStatus.map((r) => [r.key, r.count])) as Record<string, number>;
  return {
    total: Object.values(statusMap).reduce((a, b) => a + b, 0),
    byStatus: statusMap,
    byCategory: Object.fromEntries(byCategory.map((r) => [r.key, r.count])),
    inventoryValue: value?.total ?? 0,
    recent: recent.map(serialize),
  };
}
