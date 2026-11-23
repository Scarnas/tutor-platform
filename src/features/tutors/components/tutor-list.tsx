import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { formatPriceCompact } from "@/lib/format";
import { DemoBadge } from "@/ui/demo-badge";
import { PortraitSlot } from "@/ui/portrait-slot";
import type { PublicTutorSummary } from "../queries";

/** The directory as a catalogue: one row per tutor, separated by a single hairline. */
export async function TutorList({ tutors }: { tutors: PublicTutorSummary[] }) {
  const [t, domain, locale] = await Promise.all([
    getTranslations("public.tutors.card"),
    getTranslations("domain"),
    getLocale(),
  ]);

  return (
    <ul className="border-line border-t">
      {tutors.map((tutor) => {
        const formats = [
          tutor.offersOnline ? t("online") : null,
          tutor.offersInPerson && tutor.city ? t("inPerson", { city: tutor.city }) : null,
        ].filter((value): value is string => value !== null);

        return (
          <li key={tutor.id} className="border-line border-b">
            <article className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-4 py-7 md:grid-cols-[auto_1fr_auto] md:gap-x-8">
              <PortraitSlot
                name={tutor.name}
                label={domain("portraitAlt", { name: tutor.name })}
                photo={
                  tutor.photoId
                    ? { id: tutor.photoId, alt: domain("portraitPhotoAlt", { name: tutor.name }) }
                    : null
                }
              />
              <div className="min-w-0">
                <h2 className="text-xl md:text-2xl">
                  <Link
                    href={{ pathname: "/tutor/[slug]", params: { slug: tutor.slug } }}
                    className="decoration-accent underline-offset-4 hover:underline"
                  >
                    {tutor.name}
                  </Link>
                </h2>
                {tutor.isDemo ? (
                  <div className="mt-2">
                    <DemoBadge label={domain("demoBadge")} />
                  </div>
                ) : null}
                <p className="max-w-measure text-ink-soft mt-2">{tutor.headline}</p>
                <ul className="text-ink mt-4 flex flex-col gap-1 text-sm">
                  {tutor.offers.map((offer) => (
                    <li key={offer.subjectId}>
                      <span className="font-medium">{domain(`subjects.${offer.subjectKey}`)}</span>
                      <span className="text-ink-soft">
                        {", "}
                        {domain("levelRangeInline", { min: offer.minLevel, max: offer.maxLevel })}
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="text-ink-soft mt-3 text-sm">{formats.join(". ")}</p>
              </div>
              <div className="col-span-2 flex items-center justify-between gap-4 md:col-span-1 md:flex-col md:items-end md:justify-start">
                <p className="tabular font-display text-ink text-xl">
                  {t("from", { price: formatPriceCompact(tutor.fromRateCents, locale) })}
                </p>
                {tutor.reviewCount > 0 ? (
                  <p className="tabular text-ink-soft text-sm">
                    {t("reviews", { count: tutor.reviewCount })}
                  </p>
                ) : null}
                <Link
                  href={{ pathname: "/tutor/[slug]", params: { slug: tutor.slug } }}
                  aria-label={t("viewProfileOf", { name: tutor.name })}
                  className="link flex min-h-11 items-center text-sm md:mt-auto"
                >
                  {t("viewProfile")}
                </Link>
              </div>
            </article>
          </li>
        );
      })}
    </ul>
  );
}
