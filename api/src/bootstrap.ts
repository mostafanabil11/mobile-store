import { env } from "cloudflare:workers";
import { count } from "drizzle-orm";
import { seedIfEmpty as seedCatalog } from "./catalog/service.js";
import { db, schema } from "./db/index.js";
import { newId } from "./lib/ids.js";
import { hashPassword } from "./lib/password.js";
import { demoProducts } from "./products/demo.js";
import { create } from "./products/service.js";

/**
 * First-run setup, checked once per Worker instance:
 *  - creates the first admin from ADMIN_EMAIL / ADMIN_PASSWORD when there is none
 *  - inserts demo products when SEED_DEMO=true and there are no products
 *  - fills the Apple model catalog (Admin → Catalog) when it is empty
 */
async function run() {
  const [{ admins }] = await db().select({ admins: count() }).from(schema.admins);
  if (admins === 0) {
    if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD) {
      await db()
        .insert(schema.admins)
        .values({
          id: newId(),
          email: env.ADMIN_EMAIL.trim().toLowerCase(),
          name: env.ADMIN_NAME || "Admin",
          passwordHash: await hashPassword(env.ADMIN_PASSWORD),
        });
      console.log(`Created first admin account: ${env.ADMIN_EMAIL}`);
    } else {
      console.warn("No admin exists. Set ADMIN_EMAIL and ADMIN_PASSWORD to create one.");
    }
  }

  if (env.SEED_DEMO === "true") {
    const [{ products }] = await db().select({ products: count() }).from(schema.products);
    if (products === 0) {
      for (const item of demoProducts) await create(item);
      console.log(`Seeded ${demoProducts.length} demo products`);
    }
  }

  await seedCatalog();
}

let pending: Promise<void> | undefined;

export function ensureBootstrapped() {
  pending ??= run().catch((error) => {
    pending = undefined; // try again on the next request
    throw error;
  });
  return pending;
}
