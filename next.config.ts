import type { NextConfig } from "next";

const nextConfig: NextConfig = {

  // Runtime database files must never be bundled.
  outputFileTracingExcludes: {
    "/*": ["./data/**/*"],
    "next-server": ["./data/**/*"],
  },

  cacheComponents: false,

  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },

  reactStrictMode: true,
  poweredByHeader: false,
};

export default nextConfig;
