import { describe, expect, it } from "vitest";
import { decideCancellation } from "@/domain/cancellation";
import {
  type PromoTerms,
  promoDiscountCents,
  resolveDiscount,
  welcomeDiscountCents,
  welcomeLessonsLeft,
  welcomePercent,
} from "@/domain/discounts";
import { chargedCents, tutorPayoutCents } from "@/domain/pricing";

const offer = { percentByLesson: [100, 20, 20, 20], maxDiscountCents: 3000 };
const percent = (value: number) => ({ percentOff: value, amountOffCents: null });
const amount = (cents: number) => ({ percentOff: null, amountOffCents: cents });

describe("welcome offer", () => {
  it("makes the first lesson free and the next three cheaper, then stops", () => {
    expect([0, 1, 2, 3, 4, 9].map((used) => welcomePercent(used, offer))).toEqual([
      100, 20, 20, 20, 0, 0,
    ]);
    expect([0, 3, 4, 7].map((used) => welcomeLessonsLeft(used, offer))).toEqual([4, 1, 0, 0]);
    expect(welcomeDiscountCents(2400, 0, offer)).toBe(2400);
    expect(welcomeDiscountCents(2400, 1, offer)).toBe(480);
    expect(welcomeDiscountCents(2400, 4, offer)).toBe(0);
  });

  it("never takes more than the cap off one lesson", () => {
    expect(welcomeDiscountCents(6000, 0, offer)).toBe(3000);
    expect(welcomeDiscountCents(20_000, 1, offer)).toBe(3000);
  });
});

describe("promo codes", () => {
  it("takes a percentage or a fixed amount, never more than the price", () => {
    expect(promoDiscountCents(2400, percent(25))).toBe(600);
    expect(promoDiscountCents(2400, amount(1000))).toBe(1000);
    expect(promoDiscountCents(2400, amount(5000))).toBe(2400);
    expect(promoDiscountCents(2400, percent(100))).toBe(2400);
  });
});

describe("choosing the discount", () => {
  const resolve = (welcomeUsed: number | null, promo: PromoTerms | null) =>
    resolveDiscount({ priceCents: 2400, welcomeUsed, offer, promo });

  it("applies the larger one and does not add them up", () => {
    expect(resolve(1, percent(50))).toEqual({ discountCents: 1200, source: "promo" });
    expect(resolve(1, percent(10))).toEqual({ discountCents: 480, source: "welcome" });
    expect(resolve(0, percent(50))).toEqual({ discountCents: 2400, source: "welcome" });
  });

  it("keeps the code unspent when the welcome offer is just as good", () => {
    expect(resolve(1, percent(20))).toEqual({ discountCents: 480, source: "welcome" });
  });

  it("gives nothing once the offer is used up or withdrawn, unless a code applies", () => {
    expect(resolve(4, null)).toEqual({ discountCents: 0, source: null });
    expect(resolve(null, null)).toEqual({ discountCents: 0, source: null });
    expect(resolve(null, amount(500))).toEqual({ discountCents: 500, source: "promo" });
  });
});

describe("money around a discounted lesson", () => {
  it("pays the tutor from the list price, whatever the family paid", () => {
    const lesson = { priceCents: 2400, discountCents: 2400 };
    expect(chargedCents(lesson)).toBe(0);
    expect(tutorPayoutCents(lesson.priceCents, 25)).toBe(1800);
  });

  it("takes the late fee from what was paid, not from the list price", () => {
    const paid = chargedCents({ priceCents: 2400, discountCents: 480 });
    const late = decideCancellation({
      actor: "guardian",
      startsAt: new Date("2026-10-15T07:00:00Z"),
      now: new Date("2026-10-15T01:00:00Z"),
      priceCents: paid,
      policy: { freeUntilHoursBefore: 24, lateFeePercent: 50 },
    });
    expect(late).toEqual({ isFree: false, feeCents: 960, refundCents: 960 });
  });
});
