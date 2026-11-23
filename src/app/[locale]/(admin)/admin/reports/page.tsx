import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { lessonsPerWeek, revenuePerMonth, tutorActivity } from "@/features/admin/reports";
import {
  DemandReport,
  FunnelReport,
  HealthReport,
  TrafficReport,
} from "@/features/insights/components/insight-reports";
import { EXPORT_DATASETS } from "@/features/insights/export";
import { formatDate, formatMonth, formatPrice } from "@/lib/format";
import { requirePermission } from "@/server/authz/guard";
import { DataTable } from "@/ui/data-table";
import { DefinitionList } from "@/ui/page";
import { AppPageHeader, Section } from "@/ui/section";
import { TabLinks } from "@/ui/tabs";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/reports", { locale: await getLocale() });
}

const TABS = ["activity", "traffic", "demand", "funnel", "health"] as const;
type Tab = (typeof TABS)[number];

export default async function AdminReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ rodyti?: string }>;
}) {
  await requirePermission({ action: "report.view" });
  const [{ rodyti }, t] = await Promise.all([searchParams, getTranslations("admin.reports")]);
  const tab: Tab = TABS.find((key) => key === rodyti) ?? "activity";
  const now = new Date();

  return (
    <>
      <AppPageHeader title={t("title")} />
      <TabLinks
        label={t("title")}
        current={tab}
        tabs={TABS.map((key) => ({
          key,
          label: t(`tabs.${key}`),
          href: { pathname: "/admin/reports", query: key === "activity" ? {} : { rodyti: key } },
        }))}
      />
      {tab === "activity" ? <ActivityReport now={now} /> : null}
      {tab === "traffic" ? <TrafficReport now={now} /> : null}
      {tab === "demand" ? <DemandReport now={now} /> : null}
      {tab === "funnel" ? <FunnelReport now={now} /> : null}
      {tab === "health" ? <HealthReport now={now} /> : null}

      <Section title={t("export.title")}>
        <p className="max-w-measure text-ink-soft">{t("export.lead")}</p>
        <ul className="mt-4 flex flex-wrap gap-x-8 gap-y-2">
          {EXPORT_DATASETS.map((dataset) => (
            <li key={dataset}>
              <a href={`/api/admin/insights/export?dataset=${dataset}`} download className="link">
                {t(`export.${dataset}`)}
              </a>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

/** Lessons, revenue and tutor activity, from the records the platform already keeps. */
async function ActivityReport({ now }: { now: Date }) {
  const [t, locale, weeks, months, tutors] = await Promise.all([
    getTranslations("admin.reports"),
    getLocale(),
    lessonsPerWeek(now),
    revenuePerMonth(),
    tutorActivity(now),
  ]);
  const number = (value: number | string) => <span className="tabular">{value}</span>;

  return (
    <>
      <Section title={t("tutorsTitle")}>
        <DefinitionList
          className="max-w-[32rem] sm:grid-cols-[1fr_auto]"
          items={[
            { term: t("approved"), value: number(tutors.approved) },
            { term: t("taughtRecently"), value: number(tutors.taughtRecently) },
          ]}
        />
      </Section>

      <Section title={t("lessonsTitle")}>
        {weeks.length === 0 ? (
          <p className="text-ink-soft">{t("empty")}</p>
        ) : (
          <div className="max-w-[32rem]">
            <DataTable
              minWidth="20rem"
              columns={[
                { label: t("lessonsColumns.week") },
                { label: t("lessonsColumns.booked"), align: "right" },
                { label: t("lessonsColumns.delivered"), align: "right" },
              ]}
              rows={weeks.map((week) => ({
                key: week.week.toISOString(),
                cells: [
                  number(formatDate(week.week, locale)),
                  number(week.booked),
                  number(week.delivered),
                ],
              }))}
            />
          </div>
        )}
      </Section>

      <Section title={t("revenueTitle")}>
        {months.length === 0 ? (
          <p className="text-ink-soft">{t("empty")}</p>
        ) : (
          <div className="max-w-[44rem]">
            <DataTable
              minWidth="30rem"
              columns={[
                { label: t("revenueColumns.month") },
                { label: t("revenueColumns.payments"), align: "right" },
                { label: t("revenueColumns.gross"), align: "right" },
                { label: t("revenueColumns.refunded"), align: "right" },
                { label: t("revenueColumns.net"), align: "right" },
              ]}
              rows={months.map((month) => ({
                key: month.month.toISOString(),
                cells: [
                  formatMonth(month.month, locale),
                  number(month.payments),
                  number(formatPrice(month.grossCents, locale)),
                  number(formatPrice(month.refundedCents, locale)),
                  number(formatPrice(month.grossCents - month.refundedCents, locale)),
                ],
              }))}
            />
          </div>
        )}
        <p className="max-w-measure text-ink-soft mt-4 text-sm">{t("revenueNote")}</p>
      </Section>
    </>
  );
}
