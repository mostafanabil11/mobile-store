import { proxyToApi } from "@/lib/proxy";

/** Product photos stored in R2, served from the storefront's own domain. */
export async function GET(request: Request, { params }: RouteContext<"/uploads/[...path]">) {
  const { path } = await params;
  return proxyToApi(request, `/api/uploads/${path.map(encodeURIComponent).join("/")}`);
}
