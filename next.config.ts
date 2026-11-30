import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Teachers upload slides and recordings of up to 200 MB (MAX_COURSE_FILE in src/lib/storage.ts). Both limits need raising:
  // the proxy buffers request bodies (default 10 MB) and server actions refuse bodies over 1 MB.
  experimental: { proxyClientMaxBodySize: "210mb", serverActions: { bodySizeLimit: "210mb" } },
};

export default nextConfig;
