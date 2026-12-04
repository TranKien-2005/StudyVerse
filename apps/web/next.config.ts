import type { NextConfig } from "next";

const apiOrigin = process.env.API_INTERNAL_URL ?? "http://127.0.0.1:4000";

const config: NextConfig = {
  devIndicators: false,
  // The dev server only trusts `localhost` by default; opening http://127.0.0.1:3000 would block HMR and hydration.
  allowedDevOrigins: ["127.0.0.1"],
  // AI capture can take up to ~2 minutes for large photos; keep the /api proxy open longer than the API timeout.
  experimental: { proxyTimeout: 150_000 },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }];
  },
};

export default config;

