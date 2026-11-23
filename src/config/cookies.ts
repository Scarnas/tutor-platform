/**
 * Cookie categories beyond the strictly necessary ones. Each entry makes the notice ask for
 * opt-in consent before anything in that category may be set; nothing optional runs before it.
 */
export const optionalCookieCategories: readonly { key: "marketing" }[] = [{ key: "marketing" }];

export type OptionalCookieCategory = (typeof optionalCookieCategories)[number]["key"];

export const CONSENT_COOKIE = "tutorbase_cookie_notice";
export const CONSENT_MAX_AGE_SECONDS = 180 * 24 * 60 * 60;

/** Meta Pixel for ad measurement. Loaded only after the visitor accepts marketing cookies. */
export const META_PIXEL_ID = "1691782282613595";
/** Cookies the Meta Pixel sets on the site's own domain, removed when consent is withdrawn. */
export const META_PIXEL_COOKIES = ["_fbp", "_fbc"] as const;
export const META_PIXEL_COOKIE_DAYS = 90;

/** The categories a stored consent cookie value accepts. Anything malformed counts as none. */
export function parseAcceptedCategories(value: string | undefined): OptionalCookieCategory[] {
  if (!value) return [];
  try {
    const parsed: unknown = JSON.parse(value);
    const accepted = (parsed as { accepted?: unknown })?.accepted;
    if (!Array.isArray(accepted)) return [];
    const known = new Set<string>(optionalCookieCategories.map((category) => category.key));
    return accepted.filter((key): key is OptionalCookieCategory => known.has(String(key)));
  } catch {
    return [];
  }
}
