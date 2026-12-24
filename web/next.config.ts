import type { NextConfig } from "next";

const config: NextConfig = {
  // scripts/demo-check builds into its own folder, so it never disturbs a running site.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  reactStrictMode: true,
  poweredByHeader: false,
};

export default config;
