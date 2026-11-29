#!/usr/bin/env node
/**
 * Copies the store from MongoDB (products, settings, admins + GridFS photos) into D1 and R2.
 *
 *   MONGODB_URI="mongodb+srv://..." node scripts/import-mongo.mjs --db mobile-store --local
 *   MONGODB_URI="mongodb+srv://..." node scripts/import-mongo.mjs --db mobile-store --remote
 *
 * Existing rows in D1 are replaced. Photos keep their file names, so /uploads/<file> links still work.
 * Run from the api folder; the D1 tables must exist (npm run db:migrate:local / :remote).
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { GridFSBucket, MongoClient } from "mongodb";

const args = process.argv.slice(2);
const target = args.includes("--remote") ? "--remote" : "--local";
const dbFlag = args.indexOf("--db");
const dbName = dbFlag >= 0 ? args[dbFlag + 1] : undefined;
const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error("Set MONGODB_URI to the source database.");
  process.exit(1);
}

const D1 = "mobile-store";
const BUCKET = "mobile-store-media";
// Relative on purpose: wrangler is run through a shell on Windows, and the project path may contain spaces.
const out = "migration-data";
rmSync(out, { recursive: true, force: true });
mkdirSync(join(out, "media"), { recursive: true });

const q = (v) => {
  if (v === null || v === undefined) return "NULL";
  if (typeof v === "boolean") return v ? "1" : "0";
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : "NULL";
  if (v instanceof Date) return q(v.toISOString());
  return `'${String(v).replace(/'/g, "''")}'`;
};
const iso = (d) => (d ? new Date(d).toISOString() : new Date().toISOString());
const insert = (table, row) =>
  `INSERT INTO ${table} (${Object.keys(row).join(", ")}) VALUES (${Object.values(row).map(q).join(", ")});`;

const wrangler = (...cmd) =>
  execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["wrangler", ...cmd], {
    stdio: ["ignore", "pipe", "inherit"],
    shell: process.platform === "win32",
  });

const client = await MongoClient.connect(uri);
const mongo = client.db(dbName);

const products = await mongo.collection("products").find().toArray();
const admins = await mongo.collection("admins").find().toArray();
const settingsDoc = await mongo.collection("settings").findOne();

const sql = ["DELETE FROM products;", "DELETE FROM admins;", "DELETE FROM settings;"];

for (const p of products) {
  sql.push(
    insert("products", {
      id: String(p._id),
      name: p.name,
      slug: p.slug,
      category: p.category,
      condition: p.condition,
      storage: p.storage,
      color: p.color,
      color_hex: p.colorHex,
      battery_health: p.batteryHealth,
      price: p.price,
      compare_at_price: p.compareAtPrice,
      warranty: p.warranty,
      region: p.region,
      in_the_box: p.inTheBox,
      description: p.description,
      specs: JSON.stringify((p.specs ?? []).map(({ label, value }) => ({ label, value }))),
      images: JSON.stringify(p.images ?? []),
      status: p.status ?? "available",
      featured: !!p.featured,
      quantity: p.quantity ?? 1,
      created_at: iso(p.createdAt),
      updated_at: iso(p.updatedAt),
    }),
  );
}

for (const a of admins) {
  sql.push(
    insert("admins", {
      id: String(a._id),
      email: a.email,
      name: a.name,
      password_hash: a.passwordHash,
      created_at: iso(a.createdAt),
      updated_at: iso(a.updatedAt),
    }),
  );
}

let settings;
if (settingsDoc) {
  const { _id, __v, createdAt, updatedAt, ...data } = settingsDoc;
  settings = data;
  sql.push(insert("settings", { id: 1, data: JSON.stringify(data), updated_at: iso(updatedAt) }));
}

// Photos referenced by products and the hero banner.
const wanted = new Set(
  [...products.flatMap((p) => p.images ?? []), settings?.heroImage]
    .filter((u) => typeof u === "string" && u.startsWith("/uploads/"))
    .map((u) => u.slice("/uploads/".length)),
);
const bucket = new GridFSBucket(mongo, { bucketName: "media" });
const files = await bucket.find({ filename: { $in: [...wanted] } }).toArray();
for (const file of files) {
  const chunks = [];
  for await (const chunk of bucket.openDownloadStreamByName(file.filename)) chunks.push(chunk);
  writeFileSync(join(out, "media", file.filename), Buffer.concat(chunks));
}
await client.close();

const missing = [...wanted].filter((name) => !files.some((f) => f.filename === name));
console.log(
  `Read ${products.length} products, ${admins.length} admins, ${settings ? 1 : 0} settings, ${files.length} photos` +
    (missing.length ? ` (${missing.length} referenced photos not found in GridFS)` : ""),
);

writeFileSync(join(out, "data.sql"), `${sql.join("\n")}\n`);
wrangler("d1", "execute", D1, target, "--file", join(out, "data.sql"), "--yes");
console.log(`Wrote the data to D1 (${target.slice(2)})`);

let done = 0;
for (const file of files) {
  wrangler(
    "r2", "object", "put", `${BUCKET}/${file.filename}`,
    "--file", join(out, "media", file.filename),
    "--content-type", file.metadata?.contentType ?? "application/octet-stream",
    target,
  );
  done += 1;
  if (done % 10 === 0 || done === files.length) console.log(`Uploaded ${done}/${files.length} photos to R2`);
}
console.log("Done.");
