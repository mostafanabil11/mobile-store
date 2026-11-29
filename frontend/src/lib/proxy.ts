import "server-only";
import { apiFetch } from "./upstream";

const DROP_REQUEST = ["host", "connection", "content-length", "accept-encoding"];
const DROP_RESPONSE = ["content-encoding", "content-length", "transfer-encoding", "connection"];

/** Forwards a browser request to the API unchanged (cookies included) and streams the answer back. */
export async function proxyToApi(request: Request, path: string): Promise<Response> {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  for (const h of DROP_REQUEST) headers.delete(h);

  const hasBody = request.method !== "GET" && request.method !== "HEAD";
  const res = await apiFetch(`${path}${url.search}`, {
    method: request.method,
    headers,
    body: hasBody ? request.body : undefined,
    redirect: "manual",
    // Required by Node's fetch when streaming a request body (next dev).
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);

  const out = new Headers(res.headers);
  for (const h of DROP_RESPONSE) out.delete(h);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
}
