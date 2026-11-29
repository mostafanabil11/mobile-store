import { randomBytes } from "node:crypto";

/** 24-character hex id, the same shape as the MongoDB ids the data was migrated from. */
export const newId = () => randomBytes(12).toString("hex");

export function slugify(...parts: Array<string | undefined | null>): string {
  return parts
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export const uniqueSuffix = () => randomBytes(3).toString("hex");
