import { getLocale, getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { localizedPath, type RouteHref } from "@/content/paths";
import type { Locale } from "@/content/routes";
import { TrackEvent } from "@/features/insights/components/track-event";
import type { Link } from "@/i18n/navigation";
import { ButtonLink } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Pagination } from "@/ui/pagination";
import { hasActiveFilters, type TutorFilters } from "../filters";
import { listPublicTutors } from "../queries";
import { TutorFiltersForm } from "./tutor-filters";
import { TutorList } from "./tutor-list";

type LinkHref = ComponentProps<typeof Link>["href"];

/** Filters, result count, list and pagination, shared by /korepetitoriai and subject pages. */
export async function TutorDirectory({
  filters,
  route,
  fixedSubject = false,
}: {
  filters: TutorFilters;
  route: Extract<RouteHref, object>;
  fixedSubject?: boolean;
}) {
  const [t, cta, locale, result] = await Promise.all([
    getTranslations("public.tutors"),
    getTranslations("public.cta"),
    getLocale(),
    listPublicTutors(filters),
  ]);

  const { page: _page, subject, ...rest } = filters;
  const query: Record<string, string> = {};
  for (const [key, value] of Object.entries(fixedSubject ? rest : { ...rest, subject })) {
    if (value !== undefined) query[key] = String(value);
  }
  const hrefFor = (page: number): LinkHref =>
    ({ ...route, query: page > 1 ? { ...query, page: String(page) } : query }) as LinkHref;
  const { page: _shown, ...searched } = filters;
  const search = { ...searched, results: result.total };
  const filtered = hasActiveFilters(fixedSubject ? { ...filters, subject: undefined } : filters);

  return (
    <>
      {filters.page === 1 ? (
        <TrackEvent key={JSON.stringify(search)} name="tutors.search" props={search} />
      ) : null}
      <TutorFiltersForm
        filters={filters}
        action={localizedPath(route, locale as Locale)}
        fixedSubject={fixedSubject}
      />
      <p role="status" className="tabular text-ink-soft py-5 text-sm">
        {t("resultCount", { count: result.total })}
      </p>
      {result.tutors.length > 0 ? (
        <TutorList tutors={result.tutors} />
      ) : (
        <EmptyState
          title={t(filtered ? "empty.title" : "empty.noneTitle")}
          action={<ButtonLink href="/request">{cta("request")}</ButtonLink>}
        >
          <p>{t(filtered ? "empty.body" : "empty.noneBody")}</p>
        </EmptyState>
      )}
      <Pagination page={filters.page} pageCount={result.pageCount} hrefFor={hrefFor} />
    </>
  );
}
