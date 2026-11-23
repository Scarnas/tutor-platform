import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { localizedPath } from "@/content/paths";
import type { Locale } from "@/content/routes";
import { chargedCents, lessonPriceCents } from "@/domain/pricing";
import { listStudents } from "@/features/account/students";
import { getBalanceCents } from "@/features/billing/ledger";
import { TrackEvent } from "@/features/insights/components/track-event";
import { bookLessonAction } from "@/features/lessons/actions";
import { SlotSection } from "@/features/lessons/components/slot-section";
import { quoteLessons } from "@/features/lessons/discounts";
import { getPublicTutor } from "@/features/tutors/queries";
import { redirect } from "@/i18n/navigation";
import { formatPrice, formatPriceCompact } from "@/lib/format";
import { getSessionUser } from "@/server/auth/session";
import { can } from "@/server/authz/policy";
import { db } from "@/server/db/client";
import { getPaymentProvider } from "@/server/payments";
import { consumeRateLimit } from "@/server/rate-limit";
import { ActionForm } from "@/ui/action-form";
import { Button, ButtonLink } from "@/ui/button";
import { SelectField, TextField } from "@/ui/field";
import { FormChoiceField, FormFieldset } from "@/ui/form-fields";
import { Notice } from "@/ui/notice";
import { PageHeader } from "@/ui/page";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/book/[slug]", { locale, params: routeParams });
}

const durations = policy.booking.lessonDurationsMinutes;
const selectionSchema = z.object({
  mokinys: z.uuid().optional().catch(undefined),
  dalykas: z.uuid().optional().catch(undefined),
  trukme: z.coerce.number().optional().catch(undefined),
  forma: z.enum(["online", "in_person"]).optional().catch(undefined),
  kodas: z.string().trim().min(1).max(40).optional().catch(undefined),
  savaites: z.coerce.number().int().min(1).max(policy.booking.maxSeriesWeeks).catch(1),
});

type Props = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const legend = "mb-4 font-display text-2xl";

export default async function BookPage({ params, searchParams }: Props) {
  const [{ slug }, rawSelection, locale, user] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    getSessionUser(),
  ]);
  const tutor = await getPublicTutor(slug);
  if (!tutor) notFound();

  const path = localizedPath({ pathname: "/book/[slug]", params: { slug } }, locale as Locale);
  if (!user) return redirect({ href: { pathname: "/login", query: { next: path } }, locale });

  const [t, account, domain, common] = await Promise.all([
    getTranslations("booking"),
    getTranslations("account"),
    getTranslations("domain"),
    getTranslations("common"),
  ]);
  const header = <PageHeader title={t("title")} lead={t("lead", { tutor: tutor.name })} />;

  if (!user.guardianId) {
    return (
      <div className="container-page pb-24">
        {header}
        <Notice className="max-w-measure">{t("wrongRole")}</Notice>
      </div>
    );
  }
  const guardianId = user.guardianId;
  const [students, balance] = await Promise.all([
    listStudents(guardianId),
    getBalanceCents(db, guardianId),
  ]);

  if (students.length === 0) {
    return (
      <div className="container-page pb-24">
        {header}
        <Notice title={account("overview.needStudentTitle")} className="max-w-measure">
          <p>{account("overview.needStudentBody")}</p>
          <ButtonLink href="/account/students" size="sm" className="mt-4">
            {account("overview.addStudent")}
          </ButtonLink>
        </Notice>
      </div>
    );
  }

  const selection = selectionSchema.parse(rawSelection);
  const student = students.find((candidate) => candidate.id === selection.mokinys) ?? students[0]!;
  const fits = (offer: (typeof tutor.offers)[number]) =>
    offer.minLevel <= student.level && student.level <= offer.maxLevel;
  const offer =
    tutor.offers.find((candidate) => candidate.subjectId === selection.dalykas) ??
    tutor.offers.find(fits) ??
    tutor.offers[0]!;
  const duration = durations.find((minutes) => minutes === selection.trukme) ?? 60;
  const formats = [
    ...(tutor.offersOnline ? (["online"] as const) : []),
    ...(tutor.offersInPerson ? (["in_person"] as const) : []),
  ];
  const format = formats.find((candidate) => candidate === selection.forma) ?? formats[0]!;

  const priceCents = lessonPriceCents(offer.hourlyRateCents, duration);
  const weeks = selection.savaites;
  // Looking a code up is limited per account, so codes cannot be found by trying them out.
  const codeAllowed = selection.kodas ? await consumeRateLimit("promoCode", user.userId) : true;
  const quote = await quoteLessons(db, {
    guardianId,
    pricesCents: Array.from({ length: weeks }, () => priceCents),
    promoCode: codeAllowed ? (selection.kodas ?? null) : null,
    now: new Date(),
  });
  const discountCents = quote.lessons.reduce((sum, lesson) => sum + lesson.discountCents, 0);
  const listCents = priceCents * weeks;
  const chargeCents = chargedCents({ priceCents: listCents, discountCents });
  const isFree = chargeCents === 0;
  const sources = new Set(quote.lessons.map((lesson) => lesson.source));
  const codeRejected = quote.promoRejected || !codeAllowed;

  const canPay = can(user, { action: "lesson.book", guardianId });
  const cardsEnabled = getPaymentProvider() !== null;
  const creditCovers = balance >= chargeCents;

  return (
    <div className="container-page pb-24">
      <TrackEvent name="booking.opened" />
      {header}
      <div className="max-w-[46rem]">
        <form method="get" action={path} className="border-line border-t pt-8">
          <fieldset>
            <legend className={legend}>{t("config.legend")}</legend>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <SelectField name="mokinys" label={t("config.student")} defaultValue={student.id}>
                {students.map((candidate) => (
                  <option key={candidate.id} value={candidate.id}>
                    {candidate.firstName}, {domain("levelShort", { level: candidate.level })}
                  </option>
                ))}
              </SelectField>
              <SelectField
                name="dalykas"
                label={t("config.subject")}
                defaultValue={offer.subjectId}
              >
                {tutor.offers.map((candidate) => (
                  <option key={candidate.subjectId} value={candidate.subjectId}>
                    {t("config.subjectOption", {
                      subject: domain(`subjects.${candidate.subjectKey}`),
                      price: formatPriceCompact(candidate.hourlyRateCents, locale),
                    })}
                  </option>
                ))}
              </SelectField>
              <SelectField name="trukme" label={t("config.duration")} defaultValue={duration}>
                {durations.map((minutes) => (
                  <option key={minutes} value={minutes}>
                    {domain("duration", { minutes })}
                  </option>
                ))}
              </SelectField>
              <SelectField name="forma" label={t("config.format")} defaultValue={format}>
                {formats.map((candidate) => (
                  <option key={candidate} value={candidate}>
                    {domain(`formats.${candidate}`)}
                    {candidate === "in_person" && tutor.city ? ` (${tutor.city})` : ""}
                  </option>
                ))}
              </SelectField>
              <SelectField
                name="savaites"
                label={t("series.label")}
                hint={t("series.hint")}
                defaultValue={weeks}
              >
                {Array.from({ length: policy.booking.maxSeriesWeeks }, (_, index) => index + 1).map(
                  (count) => (
                    <option key={count} value={count}>
                      {t("series.option", { count })}
                    </option>
                  ),
                )}
              </SelectField>
              <TextField
                name="kodas"
                label={t("promo.label")}
                optionalLabel={common("optional")}
                defaultValue={selection.kodas ?? ""}
                error={codeRejected ? t("promo.rejected") : undefined}
                autoComplete="off"
                autoCapitalize="characters"
                maxLength={40}
              />
            </div>
            <Button type="submit" variant="secondary" size="sm" className="mt-5">
              {t("config.show")}
            </Button>
          </fieldset>
        </form>

        {!fits(offer) ? (
          <Notice tone="error" className="mt-8">
            {t("config.noOfferForStudent", {
              level: domain("levelShort", { level: student.level }),
            })}
          </Notice>
        ) : (
          <ActionForm action={bookLessonAction} className="mt-10 flex flex-col gap-10">
            <input type="hidden" name="tutorSlug" value={tutor.slug} />
            <input type="hidden" name="studentProfileId" value={student.id} />
            <input type="hidden" name="subjectId" value={offer.subjectId} />
            <input type="hidden" name="durationMinutes" value={duration} />
            <input type="hidden" name="format" value={format} />
            <input type="hidden" name="weeks" value={weeks} />
            {quote.promo ? <input type="hidden" name="promoCode" value={quote.promo.code} /> : null}

            <div className="border-line border-t pt-8">
              <fieldset>
                <legend className={legend}>{t("slots.legend")}</legend>
                {weeks > 1 ? (
                  <p className="max-w-measure mb-4">
                    {t("series.pickFirst", { count: weeks - 1 })}
                  </p>
                ) : null}
                <SlotSection tutorProfileId={tutor.id} durationMinutes={duration} />
              </fieldset>
            </div>

            <div className="border-line border-t pt-8">
              <FormFieldset
                name="paymentMethod"
                legend={t("payment.legend")}
                legendClassName={legend}
              >
                <p className="tabular mb-2 text-lg">
                  {weeks > 1 ? t("series.price", { count: weeks }) : t("payment.price")}:{" "}
                  {discountCents > 0 ? (
                    <>
                      <s className="text-ink-soft">{formatPrice(listCents, locale)}</s>{" "}
                    </>
                  ) : null}
                  <strong>{isFree ? t("payment.free") : formatPrice(chargeCents, locale)}</strong>
                </p>
                {sources.has("promo") ? (
                  <p className="text-ink-soft mb-2">
                    {t("promo.applied", { code: quote.promo?.code ?? "" })}
                  </p>
                ) : null}
                {sources.has("welcome") ? (
                  <p className="text-ink-soft mb-2">
                    {t("welcome.applied", {
                      left: Math.max(0, quote.welcomeLessonsLeft - weeks),
                    })}
                  </p>
                ) : null}
                {isFree ? <input type="hidden" name="paymentMethod" value="credit" /> : null}
                {isFree ? null : (
                  <>
                    <FormChoiceField
                      type="radio"
                      name="paymentMethod"
                      value="credit"
                      disabled={!creditCovers}
                      defaultChecked={creditCovers}
                      label={
                        creditCovers
                          ? t("payment.credit", { balance: formatPrice(balance, locale) })
                          : t("payment.creditShort", {
                              balance: formatPrice(balance, locale),
                              missing: formatPrice(chargeCents - balance, locale),
                            })
                      }
                      showError={false}
                      required
                    />
                    <FormChoiceField
                      type="radio"
                      name="paymentMethod"
                      value="card"
                      disabled={!cardsEnabled}
                      defaultChecked={!creditCovers && cardsEnabled}
                      label={t("payment.card")}
                      description={cardsEnabled ? undefined : t("payment.cardUnavailable")}
                      showError={false}
                      required
                    />
                  </>
                )}
                <p className="text-ink-soft mt-2 text-sm">
                  {t("payment.policy", { hours: policy.cancellation.freeUntilHoursBefore })}
                </p>
              </FormFieldset>
            </div>

            {canPay ? (
              <SubmitButton pendingLabel={t("pending")} className="self-start">
                {t("submit")}
              </SubmitButton>
            ) : (
              <Notice>{account("balance.verifyFirst")}</Notice>
            )}
          </ActionForm>
        )}
      </div>
    </div>
  );
}
