import type { NextConfig } from "next";
import { withSentryConfig } from "@sentry/nextjs/config";
import { postHogRewriteDestinations } from "./src/domain/observability";
import { WORKSPACE_REDIRECTS } from "./src/domain/workspace-navigation";

const posthogDestinations = postHogRewriteDestinations(process.env);

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["pino"],
  // FFmpeg is loaded only by the dedicated video worker, never by web routes.
  // Credentials and mutable development data must never travel in server bundles.
  outputFileTracingExcludes: {
    "/*": ["./.env*", "./.local/**/*", "./.git/**/*", "./.npm-cache/**/*"],
  },
  // Resolve the retired directory before its loading boundary can start streaming.
  async redirects() {
    return [
      { source: "/crews", destination: "/players?tab=crews", permanent: true },
      ...WORKSPACE_REDIRECTS,
    ];
  },
  // First-party PostHog ingest proxy restricted strictly to allowlisted PostHog Cloud hosts.
  async rewrites() {
    return [
      {
        source: "/ingest/static/:path*",
        destination: `${posthogDestinations.assetsHost}/static/:path*`,
      },
      {
        source: "/ingest/:path*",
        destination: `${posthogDestinations.ingestHost}/:path*`,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/models/vision/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=604800, stale-while-revalidate=2592000" },
        ],
      },
      {
        source: "/games/clue/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" },
        ],
      },
      {
        source: "/images/:path*",
        headers: [
          { key: "Cache-Control", value: "public, max-age=3600, stale-while-revalidate=86400" },
        ],
      },
      {
        source: "/sw.js",
        headers: [
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Security-Policy", value: "default-src 'self'; script-src 'self'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
        ],
      },
    ];
  },
  poweredByHeader: false,
  devIndicators: false,
  allowedDevOrigins: [
    "127.0.0.1",
    ...(process.env.SLIPER_LAN_HOST ? [process.env.SLIPER_LAN_HOST] : []),
  ],
};

export default withSentryConfig(nextConfig, {
  silent: !process.env.CI,
  telemetry: false,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
  },
});
