import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { subjectBySlug } from "@/content/subjects";
import { formatDate } from "@/lib/format";
import { DataTable } from "@/ui/data-table";
import { DefinitionList } from "@/ui/page";
import { Section } from "@/ui/section";
import { VITAL_METRICS } from "../events";
import {
  bookingFunnel,
  emailsPerWeek,
  errorsByRoute,
  errorsPerDay,
  notFoundPaths,
  requestDemand,
  requestFunnel,
  searchDemand,
  topPages,
  trafficPerWeek,
  trafficSources,
  unmetSearches,
  vitalsByRoute,
} from "../reports";

type Translator = Awaited<ReturnType<typeof getTranslations>>;

const number = (value: number | string) => <span className="tabular">{value}</span>;
const note = (text: string) => <p className="max-w-measure text-ink-soft mt-6 text-sm">{text}</p>;

/** A titled table, or the "no data yet" line when there is nothing to show. */
function Report({
  title,
  empty,
  columns,
  rows,
  width = "44rem",
}: {
  title: string;
  empty: string;
  columns: string[];
  rows: ReactNode[][];
  width?: string;
}) {
  return (
    <Section title={title}>
      {rows.length === 0 ? (
        <p className="text-ink-soft">{empty}</p>
      ) : (
        <div style={{ maxWidth: width }}>
          <DataTable
            minWidth="20rem"
            columns={columns.map((label, index) => ({
              label,
              align: index === 0 ? "left" : "right",
            }))}
            rows={rows.map((cells, index) => ({ key: String(index), cells }))}
          />
        </div>
      )}
    </Section>
  );
}

function subjectName(domain: Translator, slug: string | null, fallback: string): string {
  const subject = slug ? subjectBySlug(slug) : null;
  return subject ? domain(`subjects.${subject.key}`) : fallback;
}

export async function TrafficReport({ now }: { now: Date }) {
  const [t, locale, weeks, pages, sources] = await Promise.all([
    getTranslations("admin.reports"),
    getLocale(),
    trafficPerWeek(now),
    topPages(now),
    trafficSources(now),
  ]);
  const empty = t("empty");
  return (
    <>
      {note(t("anonymous"))}
      <Report
        title={t("traffic.weeklyTitle")}
        empty={empty}
        width="32rem"
        columns={[t("traffic.week"), t("traffic.views"), t("traffic.visits")]}
        rows={weeks.map((week) => [
          number(formatDate(week.week, locale)),
          number(week.views),
          number(week.visits),
        ])}
      />
      <Report
        title={t("traffic.pagesTitle")}
        empty={empty}
        columns={[t("traffic.page"), t("traffic.views"), t("traffic.visits")]}
        rows={pages.map((page) => [page.path, number(page.views), number(page.visits)])}
      />
      <Report
        title={t("traffic.referrersTitle")}
        empty={empty}
        width="32rem"
        columns={[t("traffic.host"), t("traffic.visits")]}
        rows={sources.referrers.map((referrer) => [referrer.host, number(referrer.visits)])}
      />
      <Report
        title={t("traffic.campaignsTitle")}
        empty={empty}
        columns={[t("traffic.campaign"), t("traffic.visits")]}
        rows={sources.campaigns.map((campaign) => [
          [campaign.source, campaign.medium, campaign.campaign].filter(Boolean).join(", "),
          number(campaign.visits),
        ])}
      />
      <Report
        title={t("traffic.devicesTitle")}
        empty={empty}
        width="32rem"
        columns={[t("traffic.device"), t("traffic.visits")]}
        rows={sources.devices.map((device) => [
          t.has(`traffic.devices.${device.device}`)
            ? t(`traffic.devices.${device.device}` as "traffic.devices.mobile")
            : device.device,
          number(device.visits),
        ])}
      />
      {note(t("period"))}
    </>
  );
}

export async function DemandReport({ now }: { now: Date }) {
  const [t, domain, searches, unmet, tutors, subjects, requests] = await Promise.all([
    getTranslations("admin.reports"),
    getTranslations("domain"),
    searchDemand(now),
    unmetSearches(now),
    topPages(now, "/tutor/[slug]"),
    topPages(now, "/tutors/[subject]"),
    requestDemand(now),
  ]);
  const empty = t("empty");
  const any = t("demand.any");
  const band = (level: string | null) =>
    level && domain.has(`levelBands.${level}`)
      ? domain(`levelBands.${level}` as "levelBands.primary")
      : any;
  const pageColumns = [t("demand.page"), t("demand.views")];

  return (
    <>
      <Report
        title={t("demand.searchesTitle")}
        empty={empty}
        columns={[
          t("demand.subject"),
          t("demand.level"),
          t("demand.searches"),
          t("demand.emptySearches"),
        ]}
        rows={searches.map((row) => [
          subjectName(domain, row.subject, any),
          band(row.level),
          number(row.searches),
          number(row.empty),
        ])}
      />
      <Report
        title={t("demand.unmetTitle")}
        empty={empty}
        columns={[t("demand.filters"), t("demand.searches")]}
        rows={unmet.map((row) => [
          [
            subjectName(domain, row.subject, ""),
            row.level ? band(row.level) : "",
            row.format ? domain(`formats.${row.format}` as "formats.online") : "",
            row.language ? domain(`languages.${row.language}` as "languages.lt") : "",
            row.maxPrice ? t("demand.maxPrice", { price: row.maxPrice }) : "",
          ]
            .filter(Boolean)
            .join(", ") || any,
          number(row.searches),
        ])}
      />
      <Report
        title={t("demand.tutorsTitle")}
        empty={empty}
        width="32rem"
        columns={pageColumns}
        rows={tutors.map((page) => [page.path, number(page.views)])}
      />
      <Report
        title={t("demand.subjectsTitle")}
        empty={empty}
        width="32rem"
        columns={pageColumns}
        rows={subjects.map((page) => [page.path, number(page.views)])}
      />
      <Report
        title={t("demand.requestsTitle")}
        empty={empty}
        columns={[t("demand.subject"), t("demand.level"), t("demand.requests")]}
        rows={requests.bySubject.map((row) => [
          domain(`subjects.${row.subject}` as "subjects.mathematics"),
          domain("levelShort", { level: row.level }),
          number(row.requests),
        ])}
      />
      <Report
        title={t("demand.goalsTitle")}
        empty={empty}
        width="32rem"
        columns={[t("demand.goal"), t("demand.requests")]}
        rows={requests.byGoal.map((row) => [domain(`goals.${row.goal}`), number(row.requests)])}
      />
      <Report
        title={t("demand.citiesTitle")}
        empty={empty}
        width="32rem"
        columns={[t("demand.city"), t("demand.requests")]}
        rows={requests.byCity.map((row) => [row.city, number(row.requests)])}
      />
      {note(t("period"))}
    </>
  );
}

/** Stages of a funnel with each one's share of the first. */
function stageRows(stages: { label: string; value: number }[], locale: string): ReactNode[][] {
  const first = stages[0]?.value ?? 0;
  const percent = new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  return stages.map((stage) => [
    stage.label,
    number(stage.value),
    number(first > 0 ? percent.format(stage.value / first) : ""),
  ]);
}

export async function FunnelReport({ now }: { now: Date }) {
  const [t, locale, request, booking] = await Promise.all([
    getTranslations("admin.reports"),
    getLocale(),
    requestFunnel(now),
    bookingFunnel(now),
  ]);
  const columns = [t("funnel.stage"), t("funnel.count"), t("funnel.share")];
  const requestStages = [
    ...request.steps.map((step) => ({
      label: t("funnel.formStep", { step: step.step }),
      value: step.visits,
    })),
    { label: t("funnel.submitted"), value: request.submitted },
    { label: t("funnel.matched"), value: request.matched },
    { label: t("funnel.withLesson"), value: request.withLesson },
  ];
  const bookingStages = [
    { label: t("funnel.opened"), value: booking.opened },
    { label: t("funnel.slotSelected"), value: booking.slotSelected },
    { label: t("funnel.booked"), value: booking.booked },
    { label: t("funnel.confirmed"), value: booking.confirmed },
  ];

  return (
    <>
      <Report
        title={t("funnel.requestTitle")}
        empty={t("empty")}
        columns={columns}
        rows={stageRows(requestStages, locale)}
      />
      {request.medianHoursToMatch !== null ? (
        <DefinitionList
          className="mt-6 max-w-[44rem] sm:grid-cols-[1fr_auto]"
          items={[
            {
              term: t("funnel.medianToMatch"),
              value: number(t("funnel.hours", { hours: Math.round(request.medianHoursToMatch) })),
            },
          ]}
        />
      ) : null}
      <Report
        title={t("funnel.bookingTitle")}
        empty={t("empty")}
        columns={columns}
        rows={stageRows(bookingStages, locale)}
      />
      {note(`${t("funnel.note")} ${t("period")}`)}
    </>
  );
}

export async function HealthReport({ now }: { now: Date }) {
  const [t, locale, vitals, days, routes, missing, emails] = await Promise.all([
    getTranslations("admin.reports"),
    getLocale(),
    vitalsByRoute(now),
    errorsPerDay(now),
    errorsByRoute(now),
    notFoundPaths(now),
    emailsPerWeek(now),
  ]);
  const empty = t("empty");
  const score = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const vital = (metric: (typeof VITAL_METRICS)[number], value: number | null) =>
    value === null ? "" : number(metric === "CLS" ? score.format(value) : Math.round(value));

  return (
    <>
      <Report
        title={t("health.vitalsTitle")}
        empty={empty}
        width="56rem"
        columns={[t("health.route"), ...VITAL_METRICS, t("health.samples")]}
        rows={vitals.map((row) => [
          row.route,
          ...VITAL_METRICS.map((metric) => vital(metric, row[metric])),
          number(row.samples),
        ])}
      />
      {note(t("health.vitalsNote"))}
      <Report
        title={t("health.errorsTitle")}
        empty={empty}
        width="32rem"
        columns={[t("health.day"), t("health.server"), t("health.client")]}
        rows={days.map((day) => [
          number(formatDate(day.day, locale)),
          number(day.server),
          number(day.client),
        ])}
      />
      <Report
        title={t("health.errorRoutesTitle")}
        empty={empty}
        width="56rem"
        columns={[t("health.where"), t("health.side"), t("health.error"), t("health.errors")]}
        rows={routes.map((row) => [
          row.route ?? "",
          t(row.name === "error.server" ? "health.server" : "health.client"),
          row.errorName ?? "",
          number(row.errors),
        ])}
      />
      <Report
        title={t("health.notFoundTitle")}
        empty={empty}
        columns={[t("health.address"), t("health.hits")]}
        rows={missing.map((row) => [row.path, number(row.hits)])}
      />
      <Report
        title={t("health.emailsTitle")}
        empty={empty}
        width="32rem"
        columns={[t("health.week"), t("health.sent"), t("health.failed")]}
        rows={emails.map((week) => [
          number(formatDate(week.week, locale)),
          number(week.sent),
          number(week.failed),
        ])}
      />
    </>
  );
}
