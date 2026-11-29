import { Router } from "express";
import { z } from "zod";
import * as catalog from "../catalog/service.js";
import { requireAdmin } from "../lib/auth.js";
import { clearCache } from "../lib/cache.js";
import { parse } from "../lib/http.js";

const searchSchema = z.object({ q: z.string().trim().max(60).default("") });

/** The store's own Apple model catalog (admin only). */
export const catalogRouter = Router();
catalogRouter.use(requireAdmin);

catalogRouter.get("/search", async (req, res) => {
  res.json(await catalog.search(parse(searchSchema, req.query).q));
});
catalogRouter.get("/devices/:slug", async (req, res) => {
  res.json(await catalog.device(req.params.slug));
});
catalogRouter.post("/fill-missing", async (_req, res) => {
  const result = await catalog.fillMissing(); // may add photos to products
  clearCache();
  res.json(result);
});

catalogRouter.get("/models", async (_req, res) => {
  res.json(await catalog.listAll());
});
catalogRouter.post("/models", async (req, res) => {
  res.status(201).json(await catalog.create(parse(catalog.modelInputSchema, req.body)));
});
catalogRouter.patch("/models/:slug", async (req, res) => {
  res.json(await catalog.update(req.params.slug, parse(catalog.modelUpdateSchema, req.body)));
});
catalogRouter.delete("/models/:slug", async (req, res) => {
  res.json(await catalog.remove(req.params.slug));
});
