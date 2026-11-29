import { env } from "cloudflare:workers";
import { eq, sql } from "drizzle-orm";
import { db, schema } from "../db/index.js";
import { badRequest, HttpError, notFound } from "../lib/http.js";
import { saveImage } from "../lib/media.js";
import { fetchDummyJsonDevices, SLUG_PREFIX } from "./dummyjson.js";
import { type CatalogDevice, displayName, mapDevice, nameKey, type RawDevice } from "./mapper.js";

/**
 * Apple device catalog used to prefill product specs and photos. Two free sources:
 *  - phone-specs-api (GSMArena data): iPhone, iPad, Apple Watch with specs and photos
 *  - DummyJSON: a few Macs, AirPods and accessories with studio renders
 * Demo/dev use only: swap the photos for your own or licensed images before going live.
 *
 * Results are cached in memory, which on Workers lasts as long as the isolate does (minutes to hours).
 */

export interface ListedDevice {
  slug: string;
  name: string;
  image: string;
}

const LIST_TTL = 12 * 60 * 60 * 1000;
const IMAGE_HOSTS = /(^|\.)(gsmarena\.com|dummyjson\.com)$/i;
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

let cachedList: { at: number; ttl: number; devices: ListedDevice[] } | undefined;
const details = new Map<string, CatalogDevice>();

const base = () => (env.CATALOG_API_URL || "https://phone-specs-api.vercel.app").replace(/\/$/, "");

async function getJson<T>(path: string): Promise<T> {
  // The free phone-specs-api scrapes GSMArena, which sometimes blocks it (it then answers 500 / 429).
  const unavailable = () =>
    new HttpError(502, "The device catalog is unavailable right now. You can still fill in the details by hand.");
  const res = await fetch(`${base()}${path}`, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!res?.ok) {
    if (res?.status === 404) throw notFound("Unknown model");
    console.warn(`Catalog ${path} failed: ${res ? res.status : "unreachable"}`);
    throw unavailable();
  }
  const body = (await res.json().catch(() => null)) as { status: boolean; data: T } | null;
  if (!body?.status) throw unavailable();
  return body.data;
}

async function phoneDevices(): Promise<ListedDevice[]> {
  type Page = { last_page: number; phones: { phone_name: string; slug: string; image: string }[] };
  const path = (page: number) => `/brands/apple-phones-48?page=${page}`;
  const first = await getJson<Page>(path(1));
  const rest = await Promise.all(
    Array.from({ length: Math.min(first.last_page, 20) - 1 }, (_, i) => getJson<Page>(path(i + 2))),
  );
  return [first, ...rest]
    .flatMap((p) => p.phones)
    .map((p) => ({ slug: p.slug, name: displayName(p.phone_name), image: p.image }));
}

/** All Apple devices (phones newest first, then Macs/AirPods/accessories). */
async function devices(): Promise<ListedDevice[]> {
  if (cachedList && Date.now() - cachedList.at < cachedList.ttl) return cachedList.devices;
  const [phones, extras] = await Promise.all([
    phoneDevices(),
    fetchDummyJsonDevices().catch((e: Error) => {
      console.warn(`DummyJSON unavailable: ${e.message}`);
      return [];
    }),
  ]);
  for (const extra of extras) details.set(extra.slug, extra);
  const list = [...phones, ...extras.map((d) => ({ slug: d.slug, name: d.name, image: d.thumbnail }))];
  // If a source came back empty, retry soon instead of caching the gap for hours.
  cachedList = { at: Date.now(), ttl: extras.length ? LIST_TTL : 60_000, devices: list };
  return list;
}

export async function search(q = "", limit = 12) {
  const terms = q.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  // Every query term must start a word in the name, so "16 pro" doesn't match "iPad Pro (2016)".
  return (await devices())
    .filter((d) => {
      const words = d.name.toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
      return terms.every((t) => words.some((w) => w.startsWith(t)));
    })
    .slice(0, limit);
}

export async function device(slug: string): Promise<CatalogDevice> {
  if (!/^[\w().-]+$/.test(slug)) throw notFound("Unknown model");
  const cached = details.get(slug);
  if (cached) return cached;
  if (slug.startsWith(SLUG_PREFIX)) {
    await devices(); // DummyJSON items are loaded with the list
    const extra = details.get(slug);
    if (!extra) throw notFound("Unknown model");
    return extra;
  }
  const raw = await getJson<RawDevice>(`/${encodeURIComponent(slug)}`);
  if (!raw?.phone_name) throw notFound("Unknown model");
  const mapped = mapDevice(slug, raw);
  details.set(slug, mapped);
  return mapped;
}

async function download(url: URL): Promise<string | null> {
  const res = await fetch(url, { signal: AbortSignal.timeout(20_000) }).catch(() => null);
  const type = res?.headers.get("content-type") ?? "";
  if (!res?.ok || !type.startsWith("image/")) {
    console.warn(`Skipped image ${url.href}`);
    return null;
  }
  const data = await res.arrayBuffer();
  if (data.byteLength > MAX_IMAGE_BYTES) return null;
  return saveImage(data, type.split(";")[0].trim());
}

/** Downloads catalog photos (in parallel) into R2 so the shop serves its own copies. */
export async function importImages(urls: string[]): Promise<string[]> {
  const targets = urls.slice(0, 10).map((url) => {
    let parsed: URL;
    try {
      parsed = new URL(url);
    } catch {
      throw badRequest("Invalid image URL");
    }
    if (parsed.protocol !== "https:" || !IMAGE_HOSTS.test(parsed.hostname)) {
      throw badRequest("Images can only be imported from the catalog");
    }
    return parsed;
  });
  const results = await Promise.all(targets.map(download));
  return results.filter((u): u is string => !!u);
}

/** Best catalog match for a store product name, e.g. "iPad Pro 13″ (M5)" -> "iPad Pro 13 (2025)". */
async function match(name: string) {
  const key = nameKey(name);
  const list = await devices();
  return (
    list.find((d) => nameKey(d.name) === key) ??
    list.find((d) => nameKey(d.name).startsWith(`${key} `)) ??
    list.find((d) => key.startsWith(`${nameKey(d.name)} `))
  );
}

/** Adds catalog photos (and specs, when empty) to every product that has no photos yet. */
export async function fillMissing() {
  const { products } = schema;
  const targets = await db()
    .select({ id: products.id, name: products.name, specs: products.specs })
    .from(products)
    .where(sql`json_array_length(${products.images}) = 0`);
  await devices(); // warm the model list once before matching in parallel
  const updated: string[] = [];
  const skipped: string[] = [];

  // A few products at a time keeps this quick without hammering the catalog.
  const queue = [...targets];
  const worker = async () => {
    for (let product = queue.shift(); product; product = queue.shift()) {
      const found = await match(product.name);
      const model = found ? await device(found.slug).catch(() => null) : null;
      const images = model ? await importImages(model.images) : [];
      if (!model || !images.length) {
        skipped.push(product.name);
        continue;
      }
      await db()
        .update(products)
        .set({ images, ...(product.specs.length ? {} : { specs: model.specs }) })
        .where(eq(products.id, product.id));
      updated.push(product.name);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return { updated, skipped };
}
