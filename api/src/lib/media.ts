import { env } from "cloudflare:workers";
import { randomUUID } from "node:crypto";

const EXT_BY_TYPE: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

export const isAllowedImage = (type: string) => type in EXT_BY_TYPE;

/** Stores an image in R2 and returns its public path (/uploads/<file>, served by routes/media.ts). */
export async function saveImage(data: ArrayBuffer | Uint8Array, contentType: string): Promise<string> {
  const type = isAllowedImage(contentType) ? contentType : "image/jpeg";
  const filename = `${randomUUID()}${EXT_BY_TYPE[type]}`;
  await env.MEDIA.put(filename, data, { httpMetadata: { contentType: type } });
  return `/uploads/${filename}`;
}
