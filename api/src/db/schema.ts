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
  createdAt: text("created_at").notNull().$defaultFn(now),
  updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
});

/** A single row (id = 1) holding store-wide settings as JSON; defaults live in routes/settings.ts. */
export const settings = sqliteTable("settings", {
  id: integer().primaryKey(),
  data: text({ mode: "json" }).$type<Record<string, string>>().notNull(),
  updatedAt: text("updated_at").notNull().$defaultFn(now).$onUpdateFn(now),
});

export type ProductRow = typeof products.$inferSelect;
