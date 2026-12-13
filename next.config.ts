import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  images: { qualities: [85] },
  poweredByHeader: false,
};

export default nextConfig;
