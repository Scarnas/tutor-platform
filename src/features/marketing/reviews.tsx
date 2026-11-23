import { CaretDownIcon, QuotesIcon } from "@phosphor-icons/react/dist/ssr";
import { getTranslations } from "next-intl/server";
import type { Testimonial } from "@/content/lt/testimonials";
import { Stars } from "@/ui/stars";

/** Shown before "show more": one review from each tutor in turn. */
const FIRST_VISIBLE = 6;

/** Takes one review from each tutor in turn, so the first row is not all about one person. */
function interleaveByTutor(reviews: Testimonial[]): Testimonial[] {
  const byTutor = new Map<string, Testimonial[]>();
  for (const review of reviews)
    byTutor.set(review.tutor, [...(byTutor.get(review.tutor) ?? []), review]);
  const queues = [...byTutor.values()];
  const ordered: Testimonial[] = [];
  while (queues.some((queue) => queue.length > 0)) {
    for (const queue of queues) {
      const next = queue.shift();
      if (next) ordered.push(next);
    }
  }
  return ordered;
}

function ReviewCard({
  review,
  tutorLabel,
  ratingLabel,
}: {
  review: Testimonial;
  tutorLabel: string;
  ratingLabel: string;
}) {
  return (
    <figure className="bg-surface shadow-card flex h-full flex-col rounded-lg p-6">
      <div className="flex items-center justify-between">
        <QuotesIcon size={32} weight="fill" aria-hidden className="text-sun" />
        <Stars rating={review.rating} label={ratingLabel} />
      </div>
      <blockquote className="text-ink mt-3 flex-1">„{review.quote}“</blockquote>
      <figcaption className="mt-5">
        {review.name ? <span className="text-ink block font-semibold">{review.name}</span> : null}
        <span className="text-ink-soft block text-sm">{tutorLabel}</span>
      </figcaption>
    </figure>
  );
}

/** Reviews from real families: the first few, then the rest behind a "show more" toggle. */
export async function Reviews({ reviews }: { reviews: Testimonial[] }) {
  const t = await getTranslations("public.home.reviews");
  const ordered = interleaveByTutor(reviews);
  const card = (review: Testimonial, index: number) => (
    <li key={index}>
      <ReviewCard
        review={review}
        tutorLabel={t("tutor", { name: review.tutor })}
        ratingLabel={t("rating", { rating: review.rating })}
      />
    </li>
  );
  const grid = "grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3";

  return (
    <>
      <ul className={`mt-10 ${grid}`}>{ordered.slice(0, FIRST_VISIBLE).map(card)}</ul>
      {ordered.length > FIRST_VISIBLE ? (
        <details className="group mt-6">
          <summary className="link flex min-h-11 w-fit cursor-pointer list-none items-center gap-2 font-medium [&::-webkit-details-marker]:hidden">
            <span className="group-open:hidden">{t("more")}</span>
            <span className="hidden group-open:inline">{t("less")}</span>
            <CaretDownIcon
              size={18}
              aria-hidden
              className="transition-transform duration-200 ease-out group-open:rotate-180"
            />
          </summary>
          <ul className={`mt-4 ${grid}`}>
            {ordered
              .slice(FIRST_VISIBLE)
              .map((review, index) => card(review, index + FIRST_VISIBLE))}
          </ul>
        </details>
      ) : null}
    </>
  );
}
