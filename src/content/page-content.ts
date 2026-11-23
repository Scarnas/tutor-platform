import type { PageMetaEntry } from "./meta";
import { subjectPages as ltSubjectPages, tutorPages as ltTutorPages } from "./lt/pages";
import { defaultLocale, locales, type Locale } from "./routes";
import type { SubjectKey } from "./subjects";

/**
 * Optional editorial content for a data-driven page. Every slot may be left out; the page then
 * renders from data alone. Filling a slot never requires touching a component.
 */
export type PageContent = {
  /** Replaces the default lead paragraph under the h1. */
  intro?: string;
  /** Body sections rendered after the main content, each under its own h2. */
  sections?: readonly { heading: string; paragraphs: readonly string[] }[];
  /** Question and answer pairs rendered as a list under one h2. */
  faq?: readonly { question: string; answer: string }[];
  /** Overrides for the page's title, description or OpenGraph image. */
  meta?: Partial<PageMetaEntry>;
};

export type SubjectPages = Partial<Record<SubjectKey, PageContent>>;
/** Keyed by tutor slug. */
export type TutorPages = Record<string, PageContent>;

const subjectPages: Record<Locale, SubjectPages> = { lt: ltSubjectPages };
const tutorPages: Record<Locale, TutorPages> = { lt: ltTutorPages };

const resolveLocale = (locale: string): Locale =>
  (locales as readonly string[]).includes(locale) ? (locale as Locale) : defaultLocale;

export function getSubjectPageContent(key: SubjectKey, locale: string): PageContent {
  return subjectPages[resolveLocale(locale)][key] ?? {};
}

export function getTutorPageContent(slug: string, locale: string): PageContent {
  return tutorPages[resolveLocale(locale)][slug] ?? {};
}
