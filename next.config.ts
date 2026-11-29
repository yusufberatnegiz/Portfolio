import type { NextConfig } from "next";

// Static export: no server; security headers live in vercel.json (JSON, so the CSP's reasons are here):
// script-src 'unsafe-inline': Next inlines per-page RSC payload scripts whose content (and so hash) changes every build;
// no server means no nonces. script-src/worker-src blob:: troika (drei <Text>) runs in a blob: worker that importScripts() blob: modules.
// style-src 'unsafe-inline': React style={{}} attributes. media-src data:: Howler's HTML5 unlock clip.
const nextConfig: NextConfig = {
  output: "export",
  images: { unoptimized: true },
};

export default nextConfig;
