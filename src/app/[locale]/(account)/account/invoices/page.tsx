import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { describePayment } from "@/features/billing/describe";
import { listReceipts } from "@/features/billing/service";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { EmptyState } from "@/ui/empty-state";
import { AppPageHeader } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account/invoices", { locale: await getLocale() });
}

export default async function InvoicesPage() {
  const [user, t, locale] = await Promise.all([
    requireArea("guardian"),
    getTranslations("account.invoices"),
    getLocale(),
  ]);
  const receipts = user.guardianId ? await listReceipts(user.guardianId) : [];
  const descriptions = await Promise.all(receipts.map(describePayment));

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />
      <div className="mt-10">
        {receipts.length === 0 ? (
          <EmptyState title={t("emptyTitle")}>
            <p>{t("emptyBody")}</p>
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left">
              <thead className="border-line-strong text-ink-soft border-b text-sm">
                <tr>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("columns.number")}
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("columns.date")}
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("columns.description")}
                  </th>
                  <th scope="col" className="py-3 text-right font-medium">
                    {t("columns.amount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {receipts.map((receipt, index) => (
                  <tr key={receipt.id} className="align-top">
                    <th scope="row" className="tabular py-3 pr-4 font-normal whitespace-nowrap">
                      <Link
                        href={{ pathname: "/account/invoices/[id]", params: { id: receipt.id } }}
                        className="link"
                      >
                        {receipt.invoiceNumber}
                      </Link>
                    </th>
                    <td className="tabular py-3 pr-4 whitespace-nowrap">
                      {receipt.paidAt ? formatDate(receipt.paidAt, locale) : ""}
                    </td>
                    <td className="py-3 pr-4">{descriptions[index]}</td>
                    <td className="tabular py-3 text-right whitespace-nowrap">
                      {formatPrice(receipt.amountCents, locale)}
                      {receipt.refundedCents > 0 ? (
                        <span className="text-ink-soft block text-sm">
                          {t("refunded", { amount: formatPrice(receipt.refundedCents, locale) })}
                        </span>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
