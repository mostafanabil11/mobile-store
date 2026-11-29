import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components / partial prerendering are off: OpenNext on Cloudflare Workers doesn't support them yet
  // (requests hang). Store pages fetch fresh data on every request either way.
  // Cloudflare Workers have no built-in image optimizer; product photos are already sized and cached.
  // /api/* and /uploads/* are forwarded to the API Worker by route handlers (src/app/api, src/app/uploads).
  images: { unoptimized: true },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
