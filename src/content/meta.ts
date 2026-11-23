import type { Metadata } from "next";
import { meta as ltMeta } from "./lt/meta";
import { localizedPath } from "./paths";
import { defaultLocale, locales, type Locale, type RouteId } from "./routes";

export type PageMetaEntry = {
  title: string;
  description?: string;
  /** Path of a page-specific OpenGraph image. Falls back to the site default. */
  ogImage?: string;
  /** Set to false to keep the page out of search indexes. */
  index?: boolean;
};

/** Every route must have an entry, so a new page cannot ship without a title. */
export type PageMetaCatalogue = Record<RouteId, PageMetaEntry>;

const catalogues: Record<Locale, PageMetaCatalogue> = { lt: ltMeta };

const SITE_NAME = "TutorBase";
const DEFAULT_OG_IMAGE = "/og/default";
const OG_LOCALES: Record<Locale, string> = { lt: "lt_LT" };

const fill = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (match, key: string) => values[key] ?? match);

type PageMetaOptions = {
  locale?: string;
  /** Values for dynamic segments in the URL, e.g. { subject: "matematika" }. */
  params?: Record<string, string>;
  /** Values for {placeholders} in the title and description. */
  values?: Record<string, string>;
  /** Per-page content that replaces the catalogue entry, e.g. from a subject content file. */
  override?: Partial<PageMetaEntry>;
};

const isLocale = (value: string | undefined): value is Locale =>
  value !== undefined && (locales as readonly string[]).includes(value);

/**
 * The single source of a page's <head>: title, description, canonical URL and OpenGraph data.
 * Every page's generateMetadata calls this and nothing else.
 */
export function getPageMeta(route: RouteId, options: PageMetaOptions = {}): Metadata {
  const locale = isLocale(options.locale) ? options.locale : defaultLocale;
  const entry = { ...catalogues[locale][route], ...options.override };
  const values = options.values ?? {};

  const title = fill(entry.title, values);
  const description = entry.description ? fill(entry.description, values) : undefined;
  const canonical = localizedPath({ pathname: route, params: options.params }, locale);
  const indexable = entry.index !== false;

  return {
    title: route === "/" ? { absolute: title } : title,
    description,
    alternates: { canonical },
    robots: indexable ? undefined : { index: false, follow: false },
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: OG_LOCALES[locale],
      title,
      description,
      url: canonical,
      images: [
        { url: entry.ogImage ?? DEFAULT_OG_IMAGE, width: 1200, height: 630, alt: SITE_NAME },
      ],
    },
  };
}

export const siteTitleTemplate = `%s | ${SITE_NAME}`;
