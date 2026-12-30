import type { NextConfig } from "next";

// The whole app runs in the browser, so it is exported as static files.
// NEXT_PUBLIC_BASE_PATH is only set when hosting under a sub-path (GitHub Pages).
const nextConfig: NextConfig = {
  output: "export",
  basePath: process.env.NEXT_PUBLIC_BASE_PATH ?? "",
  images: { unoptimized: true },
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
