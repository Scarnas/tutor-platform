import { env } from "@/config/env";
import { localizedPath, type RouteHref } from "@/content/paths";
import { defaultLocale, type Locale } from "@/content/routes";

/** An absolute public URL for a route, for emails, canonical links and payment redirects. */
export function absoluteUrl(href: RouteHref, locale: Locale = defaultLocale): string {
  return `${env.APP_URL}${localizedPath(href, locale)}`;
}
