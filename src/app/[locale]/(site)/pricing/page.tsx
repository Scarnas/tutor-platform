import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { lessonPriceCents } from "@/domain/pricing";
import { getPublicRateRange } from "@/features/tutors/queries";
import { formatPrice, formatPriceCompact, formatPriceRange } from "@/lib/format";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/pricing", { locale: await getLocale() });
}

const cell = "py-3 pr-6";
const numeric = "tabular py-3 pl-6 text-right";

function Section({
  id,
  title,
  children,
}: {
  id: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="border-line grid grid-cols-1 gap-x-8 gap-y-4 border-t py-10 md:grid-cols-12 md:py-14"
    >
      <h2 id={id} className="text-2xl md:col-span-4">
        {title}
      </h2>
      <div className="max-w-measure md:col-span-7 md:col-start-6">{children}</div>
    </section>
  );
}

export default async function PricingPage() {
  const [t, cta, domain, locale, range] = await Promise.all([
    getTranslations("public.pricing"),
    getTranslations("public.cta"),
    getTranslations("domain"),
    getLocale(),
    getPublicRateRange(),
  ]);
  const hours = policy.cancellation.freeUntilHoursBefore;
  // The copy assumes the offer's shape: a free first lesson, then one percentage for the rest.
  const welcome = policy.welcomeOffer;
  const lateRefund = 100 - policy.cancellation.lateFeePercent;

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />

      <Section id="range-title" title={t("range.title")}>
        {range ? (
          <>
            <p className="text-lg">
              {t("range.body", { range: formatPriceRange(range.minCents, range.maxCents, locale) })}
            </p>
            <table className="mt-6 w-full text-left">
              <caption className="sr-only">{t("range.caption")}</caption>
              <thead className="border-line-strong text-ink-soft border-b text-sm">
                <tr>
                  <th scope="col" className={`${cell} font-medium`}>
                    {t("range.duration")}
                  </th>
                  <th scope="col" className={`${numeric} font-medium`}>
                    {t("range.lowest")}
                  </th>
                  <th scope="col" className={`${numeric} font-medium`}>
                    {t("range.highest")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {policy.booking.lessonDurationsMinutes.map((minutes) => (
                  <tr key={minutes}>
                    <th scope="row" className={`${cell} font-normal`}>
                      {domain("duration", { minutes })}
                    </th>
                    <td className={numeric}>
                      {formatPrice(lessonPriceCents(range.minCents, minutes), locale)}
                    </td>
                    <td className={numeric}>
                      {formatPrice(lessonPriceCents(range.maxCents, minutes), locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        ) : (
          <p className="text-ink-soft text-lg">{t("range.empty")}</p>
        )}
      </Section>

      <Section id="payment-title" title={t("payment.title")}>
        <ul className="flex flex-col gap-4">
          <li>{t("payment.card")}</li>
          <li>{t("payment.balance")}</li>
          <li className="text-ink-soft">{t("payment.receipt")}</li>
        </ul>
      </Section>

      <Section id="welcome-title" title={t("welcome.title")}>
        <p className="max-w-measure">
          {t("welcome.body", {
            cap: formatPriceCompact(welcome.maxDiscountCents, locale),
            count: welcome.percentByLesson.length - 1,
            percent: welcome.percentByLesson[1] ?? 0,
          })}
        </p>
        <p className="max-w-measure text-ink-soft mt-3">{t("welcome.note")}</p>
      </Section>

      <Section id="packages-title" title={t("packages.title")}>
        <p className="text-ink-soft">{t("packages.lead")}</p>
        <table className="mt-6 w-full text-left">
          <thead className="border-line-strong text-ink-soft border-b text-sm">
            <tr>
              <th scope="col" className={`${cell} font-medium`}>
                {t("packages.pay")}
              </th>
              <th scope="col" className={`${numeric} font-medium`}>
                {t("packages.receive")}
              </th>
              <th scope="col" className={`${numeric} font-medium`}>
                {t("packages.bonus")}
              </th>
            </tr>
          </thead>
          <tbody>
            {policy.packages.map((offer) => (
              <tr key={offer.key}>
                <th scope="row" className={`${cell} tabular font-normal`}>
                  {formatPriceCompact(offer.priceCents, locale)}
                </th>
                <td className={numeric}>{formatPriceCompact(offer.creditCents, locale)}</td>
                <td className={numeric}>
                  {offer.creditCents > offer.priceCents
                    ? formatPriceCompact(offer.creditCents - offer.priceCents, locale)
                    : t("packages.noBonus")}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Section>

      <Section id="cancellation-title" title={t("cancellation.title")}>
        <ul className="flex flex-col gap-4">
          <li>{t("cancellation.free", { hours })}</li>
          <li>
            {lateRefund > 0
              ? t("cancellation.late", { hours, refund: lateRefund })
              : t("cancellation.lateNone", { hours })}
          </li>
          <li>{t("cancellation.tutor")}</li>
        </ul>
      </Section>

      <div className="border-line border-t pt-10">
        <ButtonLink href="/request">{cta("request")}</ButtonLink>
      </div>
    </div>
  );
}
