import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { listRequests } from "@/features/admin/requests";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { DataTable } from "@/ui/data-table";
import { AppPageHeader } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { TabLinks } from "@/ui/tabs";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/requests", { locale: await getLocale() });
}

const TABS = {
  open: ["new", "in_review"],
  matched: ["matched"],
  closed: ["closed"],
} as const;
type Tab = keyof typeof TABS;

export default async function AdminRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{ rodyti?: string }>;
}) {
  const [, { rodyti }, t, domain, locale] = await Promise.all([
    requireArea("admin"),
    searchParams,
    getTranslations("admin.requests"),
    getTranslations("domain"),
    getLocale(),
  ]);
  const tab: Tab = rodyti && rodyti in TABS ? (rodyti as Tab) : "open";
  const requests = await listRequests([...TABS[tab]]);

  return (
    <>
      <AppPageHeader title={t("title")} />
      <TabLinks
        label={t("title")}
        current={tab}
        tabs={(Object.keys(TABS) as Tab[]).map((key) => ({
          key,
          label: t(`tabs.${key}`),
          href: { pathname: "/admin/requests", query: key === "open" ? {} : { rodyti: key } },
        }))}
      />
      <div className="mt-6">
        {requests.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            columns={[
              { label: t("columns.subject") },
              { label: t("columns.contact") },
              { label: t("columns.received") },
              { label: t("columns.status") },
            ]}
            rows={requests.map((request) => ({
              key: request.id,
              cells: [
                <Link
                  key="subject"
                  href={{ pathname: "/admin/requests/[id]", params: { id: request.id } }}
                  className="link"
                >
                  {domain(`subjects.${request.subjectKey}`)},{" "}
                  {domain("levelShort", { level: request.level })}
                </Link>,
                request.contactName,
                <span key="date" className="tabular whitespace-nowrap">
                  {formatDate(request.createdAt, locale)}
                </span>,
                <StatusLabel key="status" tone={request.status === "new" ? "attention" : "neutral"}>
                  {domain(`requestStatus.${request.status}`)}
                </StatusLabel>,
              ],
            }))}
          />
        )}
      </div>
    </>
  );
}
