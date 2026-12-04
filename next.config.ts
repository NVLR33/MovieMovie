import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Local browser tests and Arena's proxied dev preview; production is unaffected.
  allowedDevOrigins: ['127.0.0.1', 'localhost', '*.e2b.app'],
};

export default nextConfig;
