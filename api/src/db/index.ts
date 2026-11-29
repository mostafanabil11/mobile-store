import { env } from "cloudflare:workers";
import { drizzle } from "drizzle-orm/d1";
import * as schema from "./schema.js";

let instance: ReturnType<typeof drizzle<typeof schema>> | undefined;

/** Drizzle client for the D1 database bound as `DB`. */
export function db() {
  instance ??= drizzle(env.DB, { schema });
  return instance;
}

export { schema };
