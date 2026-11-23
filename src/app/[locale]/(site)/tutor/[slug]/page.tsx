import { QuotesIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { testimonialsFor } from "@/content/lt/testimonials";
import { getPageMeta } from "@/content/meta";
import { getTutorPageContent } from "@/content/page-content";
import { getPublicTutor, listPublishedReviews } from "@/features/tutors/queries";
import { Link } from "@/i18n/navigation";
import { formatDate, formatPriceCompact } from "@/lib/format";
import { ButtonLink } from "@/ui/button";
import { Stars } from "@/ui/stars";
import { ContentSlots } from "@/ui/content-slots";
import { DemoBadge } from "@/ui/demo-badge";
import { DefinitionList } from "@/ui/page";
import { PortraitSlot } from "@/ui/portrait-slot";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ slug }, locale] = await Promise.all([params, getLocale()]);
  const tutor = await getPublicTutor(slug);
  if (!tutor) return {};
  return getPageMeta("/tutor/[slug]", {
    locale,
    params: { slug },
    values: { name: tutor.name },
    override: getTutorPageContent(slug, locale).meta,
  });
}

export default async function TutorProfilePage({ params }: Props) {
  const [{ slug }, locale, t, domain, faq] = await Promise.all([
    params,
    getLocale(),
    getTranslations("public.tutor"),
    getTranslations("domain"),
    getTranslations("public.faq"),
  ]);
  const tutor = await getPublicTutor(slug);
  if (!tutor) notFound();

  const [reviews, content, earlierReviews] = [
    await listPublishedReviews(tutor.id),
    getTutorPageContent(slug, locale),
    testimonialsFor(slug),
  ];
  const formats = [
    tutor.offersOnline ? domain("formats.online") : null,
    tutor.offersInPerson && tutor.city ? `${domain("formats.in_person")} (${tutor.city})` : null,
  ].filter((value): value is string => value !== null);

  return (
    <div className="container-page pb-24">
      <p className="pt-8">
        <Link href="/tutors" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <div className="grid grid-cols-1 gap-12 pt-4 lg:grid-cols-12 lg:gap-8">
        <article className="lg:col-span-7">
          <header className="flex flex-col gap-6 sm:flex-row sm:items-center">
            <PortraitSlot
              name={tutor.name}
              label={domain("portraitAlt", { name: tutor.name })}
              photo={
                tutor.photoId
                  ? { id: tutor.photoId, alt: domain("portraitPhotoAlt", { name: tutor.name }) }
                  : null
              }
              size="lg"
            />
            <div>
              <h1 className="text-3xl md:text-4xl">{tutor.name}</h1>
              <p className="max-w-measure text-ink-soft mt-3 text-lg">
                {content.intro ?? tutor.headline}
              </p>
              {tutor.isDemo ? (
                <div className="mt-3">
                  <DemoBadge label={domain("demoBadge")} />
                </div>
              ) : null}
            </div>
          </header>

          <section aria-labelledby="about-title" className="max-w-measure mt-12">
            <h2 id="about-title" className="text-2xl">
              {t("about")}
            </h2>
            <p className="mt-4 whitespace-pre-line">{tutor.bio}</p>
            <h3 className="mt-8 font-sans text-lg font-semibold tracking-normal">
              {t("education")}
            </h3>
            <p className="text-ink-soft mt-2 whitespace-pre-line">{tutor.education}</p>
          </section>

          <section aria-labelledby="offers-title" className="mt-14">
            <h2 id="offers-title" className="text-2xl">
              {t("offers")}
            </h2>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[34rem] text-left text-base">
                <thead className="border-line-strong text-ink-soft border-b text-sm">
                  <tr>
                    <th scope="col" className="py-3 pr-4 font-medium">
                      {t("offerColumns.subject")}
                    </th>
                    <th scope="col" className="py-3 pr-4 font-medium">
                      {t("offerColumns.levels")}
                    </th>
                    <th scope="col" className="py-3 pr-4 font-medium">
                      {t("offerColumns.exams")}
                    </th>
                    <th scope="col" className="py-3 text-right font-medium">
                      {t("offerColumns.price")}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {tutor.offers.map((offer) => (
                    <tr key={offer.subjectId} className="align-top">
                      <th scope="row" className="py-4 pr-4 font-medium">
                        <Link
                          href={{
                            pathname: "/tutors/[subject]",
                            params: { subject: offer.subjectSlug },
                          }}
                          className="decoration-line-strong hover:decoration-accent underline underline-offset-4"
                        >
                          {domain(`subjects.${offer.subjectKey}`)}
                        </Link>
                      </th>
                      <td className="py-4 pr-4">
                        {domain("levelRange", { min: offer.minLevel, max: offer.maxLevel })}
                      </td>
                      <td className="text-ink-soft py-4 pr-4">
                        {offer.examTracks.length > 0
                          ? offer.examTracks
                              .map((track) => domain(`examTracks.${track}`))
                              .join(", ")
                          : t("noExams")}
                      </td>
                      <td className="tabular py-4 text-right">
                        {formatPriceCompact(offer.hourlyRateCents, locale)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section aria-labelledby="reviews-title" className="max-w-measure mt-14">
            <h2 id="reviews-title" className="text-2xl">
              {t("reviews")}
            </h2>
            {reviews.length === 0 && earlierReviews.length === 0 ? (
              <div className="mt-4">
                <p className="font-medium">{t("reviewsEmptyTitle")}</p>
                <p className="text-ink-soft mt-1">{t("reviewsEmptyBody")}</p>
              </div>
            ) : (
              <ul className="mt-6 flex flex-col gap-5">
                {[
                  ...reviews.map((review) => ({
                    key: review.id,
                    rating: review.rating,
                    quote: review.body,
                    byline: t("reviewDate", { date: formatDate(review.createdAt, locale) }),
                  })),
                  ...earlierReviews.map((review, index) => ({
                    key: `earlier-${index}`,
                    rating: review.rating,
                    quote: review.quote,
                    byline: review.name ?? null,
                  })),
                ].map((review) => (
                  <li key={review.key}>
                    <figure className="bg-surface shadow-card rounded-lg p-6">
                      <div className="flex items-center justify-between">
                        <QuotesIcon size={28} weight="fill" aria-hidden className="text-sun" />
                        <Stars
                          rating={review.rating}
                          label={t("reviewRating", { rating: review.rating })}
                        />
                      </div>
                      <blockquote className="text-ink mt-3 text-lg">„{review.quote}“</blockquote>
                      {review.byline ? (
                        <figcaption className="text-ink-soft mt-4 text-sm font-medium">
                          {review.byline}
                        </figcaption>
                      ) : null}
                    </figure>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <ContentSlots content={content} faqTitle={faq("title")} />
        </article>

        <aside
          aria-labelledby="booking-title"
          className="lg:sticky lg:top-8 lg:col-span-4 lg:col-start-9 lg:self-start"
        >
          <div className="border-line-strong bg-surface rounded-sm border p-6">
            <h2 id="booking-title" className="font-sans text-sm font-semibold tracking-normal">
              {t("aside.title")}
            </h2>
            <p className="tabular font-display mt-2 text-2xl">
              {t("aside.from", { price: formatPriceCompact(tutor.fromRateCents, locale) })}
            </p>
            <DefinitionList
              stacked
              className="mt-6"
              items={[
                { term: t("aside.formats"), value: formats.join(", ") },
                {
                  term: t("aside.languages"),
                  value: tutor.languages
                    .map((language) => domain(`languages.${language}`))
                    .join(", "),
                },
              ]}
            />
            <ButtonLink
              href={{ pathname: "/book/[slug]", params: { slug: tutor.slug } }}
              className="mt-6 w-full"
            >
              {t("aside.book")}
            </ButtonLink>
            <p className="text-ink-soft mt-4 text-sm">{t("aside.contactNote")}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}
