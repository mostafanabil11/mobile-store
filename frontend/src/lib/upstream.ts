import "server-only";
import { getCloudflareContext } from "@opennextjs/cloudflare";

/** Where the API lives when there is no service binding (next dev, next build): `api` running with wrangler dev. */
const API_URL = process.env.API_URL ?? "http://localhost:4000";

type ApiBinding = { fetch: (request: Request) => Promise<Response> };

function binding(): ApiBinding | undefined {
  try {
    return (getCloudflareContext().env as { API?: ApiBinding }).API;
  } catch {
    return undefined; // not running on Workers
  }
}

/**
 * Calls the store API. On Cloudflare this goes Worker-to-Worker through the `API` service binding
 * (a workers.dev Worker can't reach another one on the same account over its public URL).
 */
export function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const api = binding();
  if (api) return api.fetch(new Request(`https://api.internal${path}`, init));
  return fetch(`${API_URL}${path}`, init);
}
