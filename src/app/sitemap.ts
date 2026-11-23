import type { MetadataRoute } from "next";
import { env } from "@/config/env";
import { localizedPath } from "@/content/paths";
import { indexableRoutes } from "@/content/routes";
import { seo } from "@/content/seo";
import { subjectCatalog } from "@/content/subjects";

export const dynamic = "force-dynamic";

/**
 * Wired to the route config but deliberately empty until `seo.indexingEnabled` is switched on.
 * Tutor profile URLs are data and are left for when SEO content is written.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  if (!seo.indexingEnabled) return [];
  const paths = [
    ...indexableRoutes.map((route) => localizedPath(route)),
    ...subjectCatalog.map((subject) =>
      localizedPath({ pathname: "/tutors/[subject]", params: { subject: subject.slug } }),
    ),
  ];
  return paths.map((path) => ({ url: `${env.APP_URL}${path}` }));
}
