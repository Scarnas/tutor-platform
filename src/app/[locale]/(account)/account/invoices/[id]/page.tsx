import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { site } from "@/config/site";
import { getPageMeta } from "@/content/meta";
import { describePayment } from "@/features/billing/describe";
import { getPayment } from "@/features/billing/service";
import { Link } from "@/i18n/navigation";
import { formatDateTime, formatPrice } from "@/lib/format";
import { requirePermission } from "@/server/authz/guard";
import { DefinitionList } from "@/ui/page";
import { PrintButton } from "@/ui/print-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/account/invoices/[id]", { locale, params: routeParams });
}

export default async function ReceiptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const payment = await getPayment(id);
  if (!payment?.invoiceNumber || !payment.paidAt) notFound();
  await requirePermission({ action: "billing.view", guardianId: payment.guardianId });

  const [t, locale, description] = await Promise.all([
    getTranslations("account.invoices.receipt"),
    getLocale(),
    describePayment(payment),
  ]);
  const seller = [
    site.legalEntity.name,
    site.legalEntity.companyCode,
    site.legalEntity.vatCode,
    site.legalEntity.address,
  ].filter((value): value is string => value !== null);

  return (
    <>
      <p className="pt-6" data-print-hidden>
        <Link href="/account/invoices" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <article className="mt-4 max-w-[44rem]">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-display text-2xl">TutorBase</p>
            <h1 className="tabular mt-6 text-2xl md:text-3xl">
              {t("title", { number: payment.invoiceNumber })}
            </h1>
          </div>
          <PrintButton>{t("print")}</PrintButton>
        </header>

        <DefinitionList
          className="mt-8"
          items={[
            {
              term: t("seller"),
              value: seller.length > 0 ? seller.join(", ") : t("sellerPending"),
            },
            { term: t("buyer"), value: `${payment.payerName}, ${payment.payerEmail}` },
            {
              term: t("paidAt"),
              value: <span className="tabular">{formatDateTime(payment.paidAt, locale)}</span>,
            },
            { term: t("method"), value: t(`methods.${payment.provider}`) },
          ]}
        />

        <table className="mt-10 w-full text-left">
          <thead className="border-line-strong text-ink-soft border-b text-sm">
            <tr>
              <th scope="col" className="py-3 pr-4 font-medium">
                {t("item")}
              </th>
              <th scope="col" className="py-3 text-right font-medium">
                {t("total")}
              </th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="py-4 pr-4">{description}</td>
              <td className="tabular py-4 text-right">
                {formatPrice(payment.amountCents, locale)}
              </td>
            </tr>
          </tbody>
          <tfoot className="border-line-strong border-t font-semibold">
            <tr>
              <th scope="row" className="py-4 pr-4 text-left">
                {t("total")}
              </th>
              <td className="tabular py-4 text-right">
                {formatPrice(payment.amountCents, locale)}
              </td>
            </tr>
            {payment.refundedCents > 0 ? (
              <tr className="text-ink-soft font-normal">
                <th scope="row" className="pb-4 text-left font-normal">
                  {t("refundedTotal")}
                </th>
                <td className="tabular pb-4 text-right">
                  {formatPrice(payment.refundedCents, locale)}
                </td>
              </tr>
            ) : null}
          </tfoot>
        </table>
        <p className="text-ink-soft mt-6 text-sm">{t("notInvoice")}</p>
      </article>
    </>
  );
}
