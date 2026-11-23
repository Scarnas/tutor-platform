import Image from "next/image";
import { getLocale, getTranslations } from "next-intl/server";
import type { FeaturedTutor } from "@/features/tutors/queries";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/cn";
import { formatPriceCompact } from "@/lib/format";
import { TutorCarousel } from "./tutor-carousel";

const photoSrc = (photoId: string) => `/api/tutor-photos/${photoId}`;

/** How much of a profile there is to show: the about-me text, or the headline without one. */
const profileText = (tutor: FeaturedTutor) =>
  (tutor.bio.trim() || tutor.headline.trim()).replace(/\s+/g, " ");

/** The hero shows the tutors whose profiles say the most about them. */
export function pickHeroTutors(tutors: FeaturedTutor[], count: number): FeaturedTutor[] {
  return [...tutors]
    .filter((tutor) => profileText(tutor).length > 0)
    .sort((a, b) => profileText(b).length - profileText(a).length)
    .slice(0, count);
}

/**
 * The hero's short profiles of real tutors: portrait, subject, rate and the start of their own
 * about-me text. The middle card is pushed out so the stack reads as people, not as a table.
 */
export async function HeroTutors({ tutors }: { tutors: FeaturedTutor[] }) {
  const [t, card, domain, locale] = await Promise.all([
    getTranslations("public.home.hero"),
    getTranslations("public.tutors.card"),
    getTranslations("domain"),
    getLocale(),
  ]);

  return (
    <div className="relative">
      <div aria-hidden className="bg-sun-soft absolute -top-8 -right-6 size-48 rounded-full" />
      <div aria-hidden className="bg-teal-soft absolute -bottom-8 -left-8 size-40 rounded-full" />
      <ul aria-label={t("photosLabel")} className="relative flex flex-col gap-4">
        {tutors.map((tutor, index) => (
          <li key={tutor.id} className={cn(index === 1 && "sm:ml-10 lg:-ml-6 xl:-ml-10")}>
            <article className="bg-surface shadow-card relative flex gap-4 rounded-lg p-4">
              <Image
                src={photoSrc(tutor.photoId!)}
                alt={domain("portraitPhotoAlt", { name: tutor.name })}
                width={96}
                height={96}
                // Already resized and compressed when it was uploaded.
                unoptimized
                preload
                className="size-20 shrink-0 rounded-sm object-cover sm:size-24"
              />
              <div className="min-w-0">
                <p className="text-lg leading-tight font-bold tracking-tight">
                  <Link
                    href={{ pathname: "/tutor/[slug]", params: { slug: tutor.slug } }}
                    aria-label={card("viewProfileOf", { name: tutor.name })}
                    className="decoration-accent underline-offset-4 after:absolute after:inset-0 hover:underline"
                  >
                    {tutor.name}
                  </Link>
                </p>
                <p className="text-accent-strong mt-0.5 text-sm font-semibold">
                  {tutor.offers
                    .slice(0, 2)
                    .map((offer) => domain(`subjects.${offer.subjectKey}`))
                    .join(", ")}
                  {" · "}
                  <span className="tabular">
                    {card("from", { price: formatPriceCompact(tutor.fromRateCents, locale) })}
                  </span>
                </p>
                <p className="text-ink-soft mt-1.5 line-clamp-2 text-sm sm:line-clamp-3">
                  {profileText(tutor)}
                </p>
              </div>
            </article>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Every featured tutor in the sliding row, with their about-me and experience texts. */
export async function FeaturedTutorCards({ tutors }: { tutors: FeaturedTutor[] }) {
  const [t, card, domain, locale] = await Promise.all([
    getTranslations("public.home.tutors"),
    getTranslations("public.tutors.card"),
    getTranslations("domain"),
    getLocale(),
  ]);

  return (
    <TutorCarousel
      tutors={tutors.map((tutor) => ({
        id: tutor.id,
        slug: tutor.slug,
        name: tutor.name,
        photoSrc: photoSrc(tutor.photoId!),
        photoAlt: domain("portraitPhotoAlt", { name: tutor.name }),
        subjects: tutor.offers.slice(0, 2).map((offer) => domain(`subjects.${offer.subjectKey}`)),
        price: card("from", { price: formatPriceCompact(tutor.fromRateCents, locale) }),
        about: (tutor.bio.trim() || tutor.headline.trim()).replace(/\s+/g, " "),
        experience: tutor.education.trim().replace(/\s+/g, " "),
        profileLabel: t("profileOf", { name: tutor.name }),
      }))}
      labels={{
        region: t("carousel"),
        about: t("about"),
        experience: t("experience"),
        profile: t("profile"),
        previous: t("previous"),
        next: t("next"),
        pause: t("pause"),
        play: t("play"),
      }}
    />
  );
}
