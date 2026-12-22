import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  // The root path has no page of its own: it sends everybody into the app. `permanent: false` answers 307, so a
  // landing page can replace it later without browsers having cached the move. The rule runs before the filesystem
  // and the proxy, so `/` never touches Supabase; Next passes the query string through to the destination.
  async redirects() {
    return [{ source: "/", destination: "/equipos", permanent: false }];
  },
  // The worker script must never be served from a cache (browsers re-check it on every launch) and may control the
  // whole origin; the offline page is revalidated so a deploy can replace it (D-48).
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
          { key: "Content-Security-Policy", value: "default-src 'self'" },
        ],
      },
      {
        source: "/offline.html",
        headers: [{ key: "Cache-Control", value: "no-cache" }],
      },
      // The family calendar is a bearer link: unindexable, never sent on as a Referer and never cached, so a
      // revoked link stops working on the next request. The rule also covers the 404 (FC-8).
      {
        source: "/familias/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "Cache-Control", value: "no-store" },
        ],
      },
    ];
  },
};

export default nextConfig;
