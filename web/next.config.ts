import type { NextConfig } from "next";

const API = process.env.QUORUM_API ?? "http://127.0.0.1:8787";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // The Quorum server owns the hold lifecycle and its renewal loop; Next proxies to it.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
};

export default nextConfig;
