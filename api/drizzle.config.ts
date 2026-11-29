import { defineConfig } from "drizzle-kit";
import { localDatabaseFile } from "./scripts/local-db.mjs";

/**
 * `npm run db:generate` writes SQL migrations from src/db/schema.ts.
 * `npm run db:studio` opens the local database (run `npm run dev` once first).
 * Set D1_REMOTE=1 plus CLOUDFLARE_ACCOUNT_ID, CLOUDFLARE_D1_TOKEN in .env to browse the live database instead.
 */
const remote = process.env.D1_REMOTE === "1";

export default defineConfig({
  dialect: "sqlite",
  schema: "./src/db/schema.ts",
  out: "./migrations",
  ...(remote
    ? {
        driver: "d1-http",
        dbCredentials: {
          accountId: process.env.CLOUDFLARE_ACCOUNT_ID!,
          databaseId: "97975144-927f-40ae-8f34-f3703d73b73c",
          token: process.env.CLOUDFLARE_D1_TOKEN!,
        },
      }
    : { dbCredentials: { url: localDatabaseFile() } }),
});
