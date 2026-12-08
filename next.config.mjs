/** @type {import('next').NextConfig} */
const config = {
  // lets a dev server run beside the production server without overwriting its build output
  distDir: process.env.NEXT_DIST_DIR || ".next",
  outputFileTracingIncludes: { "/api/**": ["./data/**"], "/stats": ["./data/**"], "/corridors": ["./data/**"], "/pwa-icon/[size]": ["./public/logo.svg"] },
  webpack(cfg, { isServer }) {
    // @anchor-lang/core's browser bundle still references `fs` (in its Node-only wallet helper).
    if (!isServer) cfg.resolve.fallback = { ...cfg.resolve.fallback, fs: false };
    return cfg;
  },
};
export default config;
