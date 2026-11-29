import { Router } from "express";
import { requireAdmin } from "../lib/auth.js";
import { parse } from "../lib/http.js";
import {
  adminListQuerySchema,
  listQuerySchema,
  productInputSchema,
  productUpdateSchema,
  statusUpdateSchema,
} from "../products/schemas.js";
import * as products from "../products/service.js";

/** Public storefront endpoints. Sold and hidden products are never returned. */
export const productsRouter = Router();

productsRouter.get("/", async (req, res) => {
  res.json(await products.listPublic(parse(listQuerySchema, req.query)));
});
productsRouter.get("/facets", async (_req, res) => {
  res.json(await products.facets());
});
productsRouter.get("/:slug", async (req, res) => {
  res.json(await products.findPublicBySlug(req.params.slug));
});
productsRouter.get("/:slug/related", async (req, res) => {
  res.json(await products.related(req.params.slug));
});

export const adminProductsRouter = Router();
adminProductsRouter.use(requireAdmin);

adminProductsRouter.get("/", async (req, res) => {
  res.json(await products.listAdmin(parse(adminListQuerySchema, req.query)));
});
adminProductsRouter.get("/stats", async (_req, res) => {
  res.json(await products.stats());
});
adminProductsRouter.get("/:id", async (req, res) => {
  res.json(await products.findById(req.params.id));
});
adminProductsRouter.post("/", async (req, res) => {
  res.status(201).json(await products.create(parse(productInputSchema, req.body)));
});
adminProductsRouter.patch("/:id", async (req, res) => {
  res.json(await products.update(req.params.id, parse(productUpdateSchema, req.body)));
});
adminProductsRouter.patch("/:id/status", async (req, res) => {
  res.json(await products.update(req.params.id, parse(statusUpdateSchema, req.body)));
});
adminProductsRouter.delete("/:id", async (req, res) => {
  res.json(await products.remove(req.params.id));
});
