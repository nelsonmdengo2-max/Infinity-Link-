import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents/partialPrefetching are disabled: this app relies on the
  // classic `export const dynamic = "force-dynamic"` segment config across
  // its dashboards and authenticated pages (see the Next 16 migration guide
  // for the `use cache` opt-in model this project may adopt later).
  // CI already runs `tsc` and `eslint` separately; keep Vercel builds resilient.
  typescript: { ignoreBuildErrors: true },
  async rewrites() {
    // Serve the brand icon for naive /favicon.ico requests (no binary file in repo).
    return [{ source: '/favicon.ico', destination: '/brand-icon.png' }];
  },
};

export default nextConfig;
