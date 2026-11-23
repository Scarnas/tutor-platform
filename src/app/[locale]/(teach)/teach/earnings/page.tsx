import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { requireTutorPage } from "@/features/teach/require-tutor";
import { listMonthlyEarnings } from "@/features/teach/service";
import { formatMonth, formatPrice } from "@/lib/format";
import { EmptyState } from "@/ui/empty-state";
import { AppPageHeader } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/teach/earnings", { locale: await getLocale() });
}

export default async function EarningsPage() {
  const [user, t, locale] = await Promise.all([
    requireTutorPage(),
    getTranslations("teach.earnings"),
    getLocale(),
  ]);
  const months = await listMonthlyEarnings(user.tutorProfileId);

  return (
    <>
      <AppPageHeader
        title={t("title")}
        lead={t("lead", { commission: policy.pricing.agencyCommissionPercent })}
      />
      <div className="mt-10 max-w-[40rem]">
        {months.length === 0 ? (
          <EmptyState title={t("title")}>
            <p>{t("empty")}</p>
          </EmptyState>
        ) : (
          <table className="w-full text-left">
            <thead className="border-line-strong text-ink-soft border-b text-sm">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">
                  {t("columns.month")}
                </th>
                <th scope="col" className="py-3 pr-4 text-right font-medium">
                  {t("columns.lessons")}
                </th>
                <th scope="col" className="py-3 text-right font-medium">
                  {t("columns.amount")}
                </th>
              </tr>
            </thead>
            <tbody>
              {months.map((month) => (
                <tr key={month.month.toISOString()}>
                  <th scope="row" className="py-3 pr-4 font-normal">
                    {formatMonth(month.month, locale)}
                  </th>
                  <td className="tabular py-3 pr-4 text-right">{month.lessonCount}</td>
                  <td className="tabular py-3 text-right">
                    {formatPrice(month.payoutCents, locale)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
