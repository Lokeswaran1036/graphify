import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // NEXT_DIST_DIR lets a production build run beside the dev server without touching its .next folder
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  devIndicators: false,
  // The on-disk Turbopack dev cache grew past 2 GB and Windows could not memory-map it ("paging file is too small"),
  // which caused stale pages and stuck loading screens. Keeping it in memory only is slower to cold-start but stable.
  experimental: { turbopackFileSystemCacheForDev: false },
  allowedDevOrigins: ["127.0.0.1", "localhost"],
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
