import { Router } from "express";
import { z } from "zod";
import * as catalog from "../catalog/service.js";
import { requireAdmin } from "../lib/auth.js";
import { parse } from "../lib/http.js";

const searchSchema = z.object({ q: z.string().trim().max(60).default("") });
const importSchema = z.object({ urls: z.array(z.url()).min(1).max(10) });

export const catalogRouter = Router();
catalogRouter.use(requireAdmin);

catalogRouter.get("/search", async (req, res) => {
  res.json(await catalog.search(parse(searchSchema, req.query).q));
});
catalogRouter.get("/devices/:slug", async (req, res) => {
  res.json(await catalog.device(req.params.slug));
});
catalogRouter.post("/import-images", async (req, res) => {
  res.json({ urls: await catalog.importImages(parse(importSchema, req.body).urls) });
});
catalogRouter.post("/fill-missing", async (_req, res) => {
  res.json(await catalog.fillMissing());
});
