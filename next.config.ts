import { randomBytes } from "node:crypto";
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  images: { qualities: [85] },
  // Each deployment shares a private fallback across serverless instances.
  // A configured runtime secret takes precedence and survives a rebuild.
  compiler: { defineServer: { OT_DEMO_BUILD_SECRET: randomBytes(32).toString("hex") } },
  poweredByHeader: false,
};

export default nextConfig;
