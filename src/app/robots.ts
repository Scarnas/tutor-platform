import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { localizedPath } from "@/content/paths";
import { seo } from "@/content/seo";

export const dynamic = "force-dynamic";

const PRIVATE_AREAS = ["/account", "/teach", "/admin", "/login", "/register"] as const;

/** Disallows everything until indexing is switched on in src/content/seo.ts. */
export default function robots(): MetadataRoute.Robots {
  if (!seo.indexingEnabled) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [...PRIVATE_AREAS.map((route) => localizedPath(route)), "/api/"],
    },
    sitemap: `${env.APP_URL}/sitemap.xml`,
  };
}
