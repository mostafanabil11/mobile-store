import { readdirSync } from "node:fs";
import { join } from "node:path";

/** Path of the SQLite file wrangler uses for the local D1 database (run from the api folder). */
export function localDatabaseFile() {
  const dir = join(process.cwd(), ".wrangler", "state", "v3", "d1", "miniflare-D1DatabaseObject");
  try {
    const file = readdirSync(dir).find((f) => f.endsWith(".sqlite"));
    if (file) return join(dir, file);
  } catch {}
  return join(dir, "missing.sqlite");
}
