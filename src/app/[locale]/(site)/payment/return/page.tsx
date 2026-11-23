import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getPageMeta } from "@/content/meta";
import { getPayment } from "@/features/billing/service";
import { TrackEvent } from "@/features/insights/components/track-event";
import { requirePermission } from "@/server/authz/guard";
import { ButtonLink } from "@/ui/button";
import { Notice } from "@/ui/notice";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/payment/return", { locale: await getLocale() });
}

/**
 * Where the payment provider sends the customer back. The page reports what the webhook has
 * recorded; it never treats the redirect itself as proof of payment.
 */
export default async function PaymentReturnPage({
  searchParams,
}: {
  searchParams: Promise<{ payment?: string }>;
}) {
  const { payment: paymentId } = await searchParams;
  if (!z.uuid().safeParse(paymentId).success) notFound();
  const payment = await getPayment(paymentId as string);
  if (!payment) notFound();
  await requirePermission({ action: "billing.view", guardianId: payment.guardianId });
  const t = await getTranslations("booking.paymentReturn");

  // A paid lesson that is not going ahead lost its slot while the customer was paying.
  const slotLost =
    payment.lessonId !== null && payment.status !== "pending" && payment.lessonStatus === "expired";

  const outcome =
    payment.status === "succeeded" && !slotLost
      ? "succeeded"
      : payment.status === "pending"
        ? "pending"
        : "failed";

  const destination = payment.lessonId ? (
    <ButtonLink href={{ pathname: "/account/lessons/[id]", params: { id: payment.lessonId } }}>
      {t("toLesson")}
    </ButtonLink>
  ) : payment.packageSeriesId ? (
    <ButtonLink href="/account/lessons">{t("toLessons")}</ButtonLink>
  ) : (
    <ButtonLink href="/account/balance">{t("toBalance")}</ButtonLink>
  );

  return (
    <div className="container-page pb-24">
      <TrackEvent key={outcome} name="payment.returned" props={{ outcome }} />
      <PageHeader title={t("title")} />
      <div className="max-w-measure">
        {outcome === "succeeded" ? (
          <>
            <Notice tone="success" title={t("succeededTitle")}>
              {t(
                payment.lessonId
                  ? "succeededLesson"
                  : payment.packageSeriesId
                    ? "succeededSeries"
                    : "succeededPackage",
              )}
            </Notice>
            <div className="mt-6">{destination}</div>
          </>
        ) : outcome === "pending" ? (
          <>
            <Notice title={t("pendingTitle")}>{t("pendingBody")}</Notice>
            <ButtonLink
              href={{ pathname: "/payment/return", query: { payment: payment.id } }}
              variant="secondary"
              className="mt-6"
            >
              {t("refresh")}
            </ButtonLink>
          </>
        ) : (
          <>
            <Notice tone="error" title={t("failedTitle")}>
              {slotLost || payment.status === "refunded" ? t("refundedBody") : t("failedBody")}
            </Notice>
            <ButtonLink href="/account" variant="secondary" className="mt-6">
              {t("toAccount")}
            </ButtonLink>
          </>
        )}
      </div>
    </div>
  );
}
