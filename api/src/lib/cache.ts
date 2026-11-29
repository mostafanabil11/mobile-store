/**
 * Tiny in-memory cache for public reads (product lists, facets, product pages, settings).
 *
 * D1 is a single database that answers one query at a time and refuses work when a burst uses too much of it
 * ("D1 DB is overloaded"). Caching each answer for a few seconds inside the Worker means a crowd of visitors shares
 * one database read instead of each causing one. Admin changes clear this instance's cache right away; other
 * instances catch up within the TTL.
 *
 * Only finished values are stored, never promises: Workers don't allow one request to wait on I/O started by another.
 */

const TTL_MS = 5_000;
const MAX_ENTRIES = 500;

const entries = new Map<string, { at: number; value: unknown }>();

export async function cached<T>(key: string, load: () => Promise<T>): Promise<T> {
  const hit = entries.get(key);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value as T;

  const value = await load();
  if (entries.size >= MAX_ENTRIES) entries.delete(entries.keys().next().value!);
  entries.set(key, { at: Date.now(), value });
  return value;
}

/** Called after any admin change so this instance never serves its own stale data. */
export function clearCache() {
  entries.clear();
}
