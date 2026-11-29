import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const CATEGORIES = ["iphone", "ipad", "mac", "watch", "airpods", "accessories"] as const;
export const CONDITIONS = ["new", "open-box", "used"] as const;
export const STATUSES = ["available", "reserved", "sold", "hidden"] as const;

export type Category = (typeof CATEGORIES)[number];
export type Condition = (typeof CONDITIONS)[number];
export type Status = (typeof STATUSES)[number];
export type Spec = { label: string; value: string };

const now = () => new Date().toISOString();

export const products = sqliteTable(
  "products",
  {
    id: text().primaryKey(),
    name: text().notNull(),
    slug: text().notNull().unique(),
    category: text().$type<Category>().notNull(),
    condition: text().$type<Condition>().notNull(),
    storage: text(),
    color: text(),
    colorHex: text("color_hex"),
    /** Battery health percentage (mostly for used devices). */
    batteryHealth: integer("battery_health"),
    price: real().notNull(),
    /** Optional original price, shown struck through. */
    compareAtPrice: real("compare_at_price"),
    warranty: text(),
    /** Region / SIM version, e.g. "Middle East · Dual SIM". */
    region: text(),
    inTheBox: text("in_the_box"),
    description: text(),
    specs: text({ mode: "json" }).$type<Spec[]>().notNull().$defaultFn(() => []),
    /** Photo URLs, usually /uploads/<file> served from R2. */
    images: text({ mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    status: text().$type<Status>().notNull().default("available"),
    featured: integer({ mode: "boolean" }).notNull().default(false),
    quantity: integer().notNull().default(1),
    createdAt: text("created_at").notNull().$defaultFn(now),
    updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
  },
  (t) => [
    index("products_category_idx").on(t.category),
    index("products_status_idx").on(t.status),
    index("products_price_idx").on(t.price),
    index("products_created_idx").on(t.createdAt),
  ],
);

export const admins = sqliteTable("admins", {
  id: text().primaryKey(),
  email: text().notNull().unique(),
  name: text().notNull(),
  passwordHash: text("password_hash").notNull(),
  /** Sessions (JWTs) issued before this moment are rejected, so a password change signs out other devices. */
  passwordChangedAt: text("password_changed_at"),
  createdAt: text("created_at").notNull().$defaultFn(now),
  updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
});

/** One-time "forgot password" links. Only a SHA-256 hash of the token is stored. */
export const passwordResetTokens = sqliteTable(
  "password_reset_tokens",
  {
    id: text().primaryKey(),
    adminId: text("admin_id")
      .notNull()
      .references(() => admins.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull().unique(),
    expiresAt: text("expires_at").notNull(),
    usedAt: text("used_at"),
    createdAt: text("created_at").notNull().$defaultFn(now),
  },
  (t) => [index("password_reset_tokens_admin_idx").on(t.adminId)],
);

/** A single row (id = 1) holding store-wide settings as JSON; defaults live in routes/settings.ts. */
export const settings = sqliteTable("settings", {
  id: integer().primaryKey(),
  data: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
  updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
});

export type CatalogColor = { name: string; hex?: string };

/**
 * The store's own Apple model catalog ("Start from a model" in the admin). Editable from Admin → Catalog;
 * seeded from src/catalog/seed.ts the first time the table is empty.
 */
export const catalogModels = sqliteTable(
  "catalog_models",
  {
    slug: text().primaryKey(),
    name: text().notNull(),
    category: text().$type<Category>().notNull(),
    /** e.g. "September 2025" */
    released: text(),
    /** Storage sizes, or case sizes for Apple Watch. */
    storageOptions: text("storage_options", { mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    colors: text({ mode: "json" }).$type<CatalogColor[]>().notNull().$defaultFn(() => []),
    specs: text({ mode: "json" }).$type<Spec[]>().notNull().$defaultFn(() => []),
    /** Photo URLs (/uploads/<file> in R2), copied onto products made from this model. */
    images: text({ mode: "json" }).$type<string[]>().notNull().$defaultFn(() => []),
    createdAt: text("created_at").notNull().$defaultFn(now),
    updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
  },
  (t) => [index("catalog_models_category_idx").on(t.category)],
);

export type ProductRow = typeof products.$inferSelect;
export type CatalogModelRow = typeof catalogModels.$inferSelect;
