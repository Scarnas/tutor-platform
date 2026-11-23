import { defaultLocale, pathnames, type Locale, type RouteId } from "./routes";

export type RouteHref =
  RouteId | { pathname: RouteId; params?: Record<string, string>; query?: Record<string, string> };

/**
 * The public path of a route in a locale, built straight from the routing config. It has no
 * framework dependency, so the worker and the tests can use it as well as the app.
 */
export function localizedPath(href: RouteHref, locale: Locale = defaultLocale): string {
  const {
    pathname,
    params = {},
    query = {},
  } = typeof href === "string" ? { pathname: href } : href;
  const entry = pathnames[pathname];
  const template: string = typeof entry === "string" ? entry : entry[locale];

  const path = template.replace(/\[(\w+)\]/g, (_match, name: string) => {
    const value = params[name];
    if (value === undefined) throw new Error(`Missing "${name}" for route ${pathname}`);
    return encodeURIComponent(value);
  });

  const prefix = locale === defaultLocale ? "" : `/${locale}`;
  const search = new URLSearchParams(query).toString();
  const full = `${prefix}${path === "/" && prefix ? "" : path}`;
  return search ? `${full}?${search}` : full;
}
