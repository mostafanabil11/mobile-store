import { env } from "cloudflare:workers";
import express, { Router } from "express";
import { requireAdmin } from "../lib/auth.js";
import { badRequest, notFound } from "../lib/http.js";
import { isAllowedImage, saveImage } from "../lib/media.js";

const MAX_FILES = 10;
const MAX_BYTES = 10 * 1024 * 1024;

export const mediaRouter = Router();

/** Serves stored photos at /api/uploads/:filename (the storefront maps /uploads/* here). */
mediaRouter.get("/uploads/:filename", async (req, res) => {
  const { filename } = req.params;
  if (!/^[\w.-]+$/.test(filename)) throw notFound();
  const object = await env.MEDIA.get(filename);
  if (!object) throw notFound();
  res.setHeader("Content-Type", object.httpMetadata?.contentType ?? "application/octet-stream");
  res.setHeader("ETag", object.httpEtag);
  // Filenames are random and never reused, so browsers may cache them forever.
  res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
  res.send(Buffer.from(await object.arrayBuffer()));
});

/**
 * Admin photo uploads (multipart field "files"). The raw body is handed to the runtime's own
 * multipart parser (Request.formData) instead of Multer, which relies on Node streams.
 */
mediaRouter.post(
  "/admin/uploads",
  requireAdmin,
  express.raw({ type: "multipart/form-data", limit: MAX_FILES * MAX_BYTES }),
  async (req, res) => {
    const contentType = req.headers["content-type"] ?? "";
    if (!contentType.startsWith("multipart/form-data") || !Buffer.isBuffer(req.body)) {
      throw badRequest("No files uploaded");
    }
    const form = await new Request("http://upload", {
      method: "POST",
      headers: { "content-type": contentType },
      body: req.body,
    }).formData();
    const files = form.getAll("files").filter((f): f is File => typeof f !== "string");
    if (!files.length) throw badRequest("No files uploaded");
    if (files.length > MAX_FILES) throw badRequest(`Up to ${MAX_FILES} images at a time`);
    for (const file of files) {
      if (!isAllowedImage(file.type)) throw badRequest("Only JPG, PNG, WebP or AVIF images are allowed");
      if (file.size > MAX_BYTES) throw badRequest("Images must be 10 MB or smaller");
    }
    const urls = await Promise.all(files.map(async (f) => saveImage(await f.arrayBuffer(), f.type)));
    res.json({ urls });
  },
);
