import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { redirects as routeRedirects } from "./src/content/routes";
import { staticSecurityHeaders } from "./src/server/security-headers";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const config: NextConfig = {
  // Pin the workspace root to this repository, whatever lockfiles exist in parent folders.
  turbopack: { root: import.meta.dirname },
  poweredByHeader: false,
  // Always render metadata in <head>. By default Next streams it into the body for browsers,
  // which crawlers and audit tools outside its built-in bot list would miss.
  htmlLimitedBots: /.*/,
  reactStrictMode: true,
  serverExternalPackages: ["@node-rs/argon2", "pg-boss", "sharp"],
  // Tutor portraits are uploaded through a server action; the default limit is 1 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  async headers() {
    return [{ source: "/:path*", headers: [...staticSecurityHeaders] }];
  },
  async redirects() {
    return routeRedirects.map((redirect) => ({
      source: redirect.from,
      destination: redirect.to,
      permanent: redirect.permanent,
    }));
  },
};

export default withNextIntl(config);
