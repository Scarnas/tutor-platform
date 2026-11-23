/**
 * The switch for search indexing. It is off: robots.txt disallows everything and the sitemap
 * is empty, so nothing is indexed while the site holds demo data and placeholder legal text.
 * Turning it on publishes the sitemap built from the route config in src/app/sitemap.ts.
 */
export const seo = { indexingEnabled: false } as const;
