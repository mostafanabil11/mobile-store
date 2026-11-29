import { proxyToApi } from "@/lib/proxy";

/** Same-origin API for the browser (admin dashboard), so the auth cookie stays first-party. */
async function handler(request: Request, { params }: RouteContext<"/api/[...path]">) {
  const { path } = await params;
  return proxyToApi(request, `/api/${path.map(encodeURIComponent).join("/")}`);
}

export { handler as DELETE, handler as GET, handler as HEAD, handler as PATCH, handler as POST, handler as PUT };
