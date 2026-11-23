import { getLocale, getTranslations } from "next-intl/server";
import { formatDate } from "@/lib/format";
import type { PaymentRecord } from "./service";

/** What a payment was for, in words: "Matematika pamoka, 2026 m. spalio 15 d." */
export async function describePayment(payment: PaymentRecord): Promise<string> {
  const [t, domain, locale] = await Promise.all([
    getTranslations("account.invoices"),
    getTranslations("domain"),
    getLocale(),
  ]);
  if (payment.subjectKey && payment.lessonStartsAt) {
    return t("lesson", {
      lesson: domain(`lessonOf.${payment.subjectKey}`),
      date: formatDate(payment.lessonStartsAt, locale),
    });
  }
  return t(payment.packageSeriesId ? "series" : "package");
}
