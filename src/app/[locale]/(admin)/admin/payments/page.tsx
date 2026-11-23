import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { refundPaymentAction } from "@/features/admin/actions";
import { describePayment } from "@/features/billing/describe";
import { listRecentPayments } from "@/features/billing/service";
import { formatDate, formatPrice } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { DataTable } from "@/ui/data-table";
import { FormTextField } from "@/ui/form-fields";
import { AppPageHeader } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/payments", { locale: await getLocale() });
}

export default async function AdminPaymentsPage() {
  const [, t, domain, locale, payments] = await Promise.all([
    requireArea("admin"),
    getTranslations("admin.payments"),
    getTranslations("domain"),
    getLocale(),
    listRecentPayments(),
  ]);
  const descriptions = await Promise.all(payments.map(describePayment));

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />
      <div className="mt-10">
        {payments.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            minWidth="58rem"
            columns={[
              { label: t("columns.date") },
              { label: t("columns.payer") },
              { label: t("columns.description") },
              { label: t("columns.amount"), align: "right" },
              { label: t("columns.status") },
              { label: t("refundTitle") },
            ]}
            rows={payments.map((payment, index) => {
              const refundable =
                payment.status === "succeeded" || payment.status === "partially_refunded"
                  ? payment.amountCents - payment.refundedCents
                  : 0;
              return {
                key: payment.id,
                cells: [
                  <span key="date" className="tabular whitespace-nowrap">
                    {formatDate(payment.paidAt ?? payment.createdAt, locale)}
                    <span className="text-ink-soft block text-sm">{payment.invoiceNumber}</span>
                  </span>,
                  payment.payerName,
                  descriptions[index],
                  <span key="amount" className="tabular whitespace-nowrap">
                    {formatPrice(payment.amountCents, locale)}
                    {payment.refundedCents > 0 ? (
                      <span className="text-ink-soft block text-sm">
                        {t("refunded", { amount: formatPrice(payment.refundedCents, locale) })}
                      </span>
                    ) : null}
                  </span>,
                  <StatusLabel
                    key="status"
                    tone={payment.status === "succeeded" ? "positive" : "muted"}
                  >
                    {domain(`paymentStatus.${payment.status}`)}
                  </StatusLabel>,
                  refundable > 0 ? (
                    <details key="refund">
                      <summary className="link flex min-h-11 cursor-pointer items-center text-sm">
                        {t("refundTitle")}
                      </summary>
                      <ActionForm
                        action={refundPaymentAction}
                        className="flex w-64 flex-col gap-4 py-3"
                      >
                        <input type="hidden" name="paymentId" value={payment.id} />
                        <FormTextField
                          id={`amount-${payment.id}`}
                          name="amount"
                          label={t("refundAmount")}
                          hint={t("refundAmountHint", { max: formatPrice(refundable, locale) })}
                          defaultValue={(refundable / 100).toFixed(2).replace(".", ",")}
                          inputMode="decimal"
                          required
                        />
                        <FormTextField
                          id={`reason-${payment.id}`}
                          name="reason"
                          label={t("refundReason")}
                          required
                        />
                        <SubmitButton variant="danger" size="sm" pendingLabel={t("refunding")}>
                          {t("refund")}
                        </SubmitButton>
                      </ActionForm>
                    </details>
                  ) : null,
                ],
              };
            })}
          />
        )}
      </div>
    </>
  );
}
