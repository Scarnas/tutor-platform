import { percentOf } from "./pricing";

export type WelcomeOffer = { percentByLesson: readonly number[]; maxDiscountCents: number };
/** Exactly one of the two is set. */
export type PromoTerms = { percentOff: number | null; amountOffCents: number | null };
export type DiscountSource = "welcome" | "promo";
export type Discount = { discountCents: number; source: DiscountSource | null };

/**
 * The welcome percentage for a family's next lesson, given how many lessons have already used
 * the offer. Zero once the offer is used up.
 */
export function welcomePercent(usedLessons: number, offer: WelcomeOffer): number {
  return offer.percentByLesson[usedLessons] ?? 0;
}

/** How many of a family's lessons the welcome offer still covers. */
export function welcomeLessonsLeft(usedLessons: number, offer: WelcomeOffer): number {
  return Math.max(0, offer.percentByLesson.length - usedLessons);
}

export function welcomeDiscountCents(
  priceCents: number,
  usedLessons: number,
  offer: WelcomeOffer,
): number {
  const percent = welcomePercent(usedLessons, offer);
  return Math.min(percentOf(priceCents, percent), offer.maxDiscountCents, priceCents);
}

export function promoDiscountCents(priceCents: number, promo: PromoTerms): number {
  const amount =
    promo.percentOff !== null
      ? percentOf(priceCents, promo.percentOff)
      : (promo.amountOffCents ?? 0);
  return Math.min(amount, priceCents);
}

/**
 * Discounts do not add up: the larger one applies. On a tie the welcome offer is used, so a
 * promo code is not spent on a lesson it did nothing for.
 */
export function resolveDiscount(input: {
  priceCents: number;
  /** Lessons that have already used the welcome offer, or null when the family has none. */
  welcomeUsed: number | null;
  offer: WelcomeOffer;
  promo: PromoTerms | null;
}): Discount {
  const welcome =
    input.welcomeUsed === null
      ? 0
      : welcomeDiscountCents(input.priceCents, input.welcomeUsed, input.offer);
  const promo = input.promo ? promoDiscountCents(input.priceCents, input.promo) : 0;
  if (promo > welcome) return { discountCents: promo, source: "promo" };
  if (welcome > 0) return { discountCents: welcome, source: "welcome" };
  return { discountCents: 0, source: null };
}
