import { httpServerHandler } from "cloudflare:node";
import { sql } from "drizzle-orm";
import express from "express";
import { ensureBootstrapped } from "./bootstrap.js";
import { db } from "./db/index.js";
import { errorHandler, notFound } from "./lib/http.js";
import { authRouter } from "./routes/auth.js";
import { catalogRouter } from "./routes/catalog.js";
import { mediaRouter } from "./routes/media.js";
import { adminProductsRouter, productsRouter } from "./routes/products.js";
import { settingsRouter } from "./routes/settings.js";

/**
 * Store API: Express running on Cloudflare Workers, with D1 (database) and R2 (photos).
 * The storefront Worker calls it through a service binding and proxies /api/* and /uploads/* to it,
 * so browsers only ever talk to the storefront's own domain.
 */
const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "1mb" }));

/** Cheap liveness check. */
app.get("/api/health", async (_req, res) => {
  const up = await db()
    .run(sql`select 1`)
    .then(() => true)
    .catch(() => false);
  res.status(up ? 200 : 503).json({ ok: up, db: up ? "up" : "down" });
});

// First-run setup (admin, demo data, catalog) only matters to the admin side; public pages skip the extra queries.
app.use(["/api/auth", "/api/admin"], async (_req, _res, next) => {
  await ensureBootstrapped();
  next();
});

app.use("/api/auth", authRouter);
app.use("/api/products", productsRouter);
app.use("/api/admin/products", adminProductsRouter);
app.use("/api/admin/catalog", catalogRouter);
app.use("/api", settingsRouter);
app.use("/api", mediaRouter);

app.use((req) => {
  throw notFound(`Cannot ${req.method} ${req.path}`);
});
app.use(errorHandler);

app.listen(4000);
export default httpServerHandler({ port: 4000 });
