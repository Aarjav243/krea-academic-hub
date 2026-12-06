import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Forms carry small files only (hand-ins, attachments: 10 MB each, a message may have a few). Big files (up to 200 MB) go to /upload instead,
  // which streams to disk. Both limits need raising from the defaults: the proxy holds bodies in memory (10 MB), server actions refuse over 1 MB.
  // Kept a bit above 10 MB so an oversized hand-in still gets the friendly "bigger than 10 MB" message.
  experimental: { proxyClientMaxBodySize: "50mb", serverActions: { bodySizeLimit: "50mb" } },
};

export default nextConfig;
