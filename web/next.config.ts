import type { NextConfig } from "next";

const API = process.env.QUORUM_API ?? "http://127.0.0.1:8787";

const nextConfig: NextConfig = {
  // A self-contained server bundle for deployment (deploy/deploy.sh).
  output: "standalone",
  // Lets a second dev origin (a separate browser wallet) load the dev server.
  allowedDevOrigins: ["127.0.0.1"],
  cacheComponents: true,
  partialPrefetching: true,
  // The in-browser Fiber node uses SharedArrayBuffer, which needs cross-origin isolation.
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Embedder-Policy", value: "require-corp" },
      ],
    }];
  },
  // The Quorum server owns the hold lifecycle and its renewal loop; Next proxies to it.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API}/api/:path*` }];
  },
};

export default nextConfig;
