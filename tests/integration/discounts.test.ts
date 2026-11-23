import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getBalanceCents } from "@/features/billing/ledger";
import { bookLesson } from "@/features/lessons/booking";
import { cancelLesson } from "@/features/lessons/changes";
import { quoteLessons } from "@/features/lessons/discounts";
import {
  createPromoCode,
  findUsablePromo,
  listPromoCodes,
  setPromoCodeActive,
} from "@/features/promo/service";
import { closeDatabase, db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { setPaymentProviderForTesting } from "@/server/payments";
import {
  bookingInput,
  createAdmin,
  createGuardian,
  createTutor,
  NOW,
  resetDatabase,
  SLOT,
} from "./fixtures";

beforeEach(async () => {
  await resetDatabase();
  setPaymentProviderForTesting({
    name: "stripe",
    createCheckout: async ({ paymentId }) => ({
      sessionId: `cs_${paymentId}`,
      url: "https://checkout.stripe.com/c/pay/test",
    }),
    refund: async () => ({ refundId: "re_test" }),
    parseWebhook: async () => {
      throw new Error("not used");
    },
  });
});
afterAll(closeDatabase);

const hoursAfter = (date: Date, hours: number) => new Date(date.getTime() + hours * 3_600_000);
const lessonRow = async (id: string) =>
  (await db.select().from(s.lessons).where(eq(s.lessons.id, id)))[0]!;

async function book(
  guardian: Awaited<ReturnType<typeof createGuardian>>,
  tutor: Awaited<ReturnType<typeof createTutor>>,
  overrides: Partial<Parameters<typeof bookLesson>[0]> = {},
) {
  const result = await bookLesson({ ...bookingInput(guardian, tutor), ...overrides }, NOW);
  if (!result.ok) throw new Error(result.error);
  return { ...result.value, lesson: await lessonRow(result.value.lessonId) };
}

async function promo(values: Partial<Parameters<typeof createPromoCode>[0]> = {}) {
  const admin = await createAdmin();
  const result = await createPromoCode({
    code: "RUDUO",
    percentOff: 50,
    amountOffCents: null,
    validUntil: null,
    maxRedemptions: null,
    perFamilyLimit: 1,
    adminUserId: admin.userId,
    ...values,
  });
  if (!result.ok) throw new Error(result.error);
  return { id: result.value.id, adminUserId: admin.userId };
}

describe("welcome offer", () => {
  it("makes the first lesson free, the next three 20% off and the fifth full price", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 10_000, welcomeOffer: true }),
      createTutor(),
    ]);
    const booked = [];
    for (let index = 0; index < 5; index++) {
      booked.push(await book(guardian, tutor, { startsAt: hoursAfter(SLOT, index * 2) }));
    }

    expect(booked.map(({ lesson }) => [lesson.discountCents, lesson.discountSource])).toEqual([
      [2400, "welcome"],
      [480, "welcome"],
      [480, "welcome"],
      [480, "welcome"],
      [0, null],
    ]);
    // The tutor is paid as for a full-price lesson every time.
    expect(booked.map(({ lesson }) => [lesson.priceCents, lesson.tutorPayoutCents])).toEqual(
      Array(5).fill([2400, 1800]),
    );
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(10_000 - 3 * 1920 - 2400);
  });

  it("confirms a free lesson at once and moves no money, even when a card was chosen", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ welcomeOffer: true }),
      createTutor(),
    ]);
    const { lesson, checkoutUrl } = await book(guardian, tutor, { paymentMethod: "card" });

    expect(checkoutUrl).toBeNull();
    expect(lesson).toMatchObject({ status: "confirmed", paymentMethod: "credit" });
    expect(await db.select().from(s.payments)).toHaveLength(0);
    expect(await db.select().from(s.packageCredits)).toHaveLength(0);
    const emails = await db.select({ template: s.emailEvents.template }).from(s.emailEvents);
    expect(emails).toHaveLength(2);
  });

  it("charges a card the discounted amount", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000, welcomeOffer: true }),
      createTutor(),
    ]);
    await book(guardian, tutor);
    await book(guardian, tutor, { startsAt: hoursAfter(SLOT, 2), paymentMethod: "card" });
    expect((await db.select().from(s.payments)).map((payment) => payment.amountCents)).toEqual([
      1920,
    ]);
  });

  it("gives exactly one free lesson when two first bookings race", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000, welcomeOffer: true }),
      createTutor(),
    ]);
    await Promise.all([
      book(guardian, tutor),
      book(guardian, tutor, { startsAt: hoursAfter(SLOT, 3) }),
    ]);
    const discounts = (await db.select().from(s.lessons)).map((lesson) => lesson.discountCents);
    expect(discounts.toSorted((a, b) => a - b)).toEqual([480, 2400]);
  });

  it("gives the free lesson back when cancelled in time, but not when cancelled late", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000, welcomeOffer: true }),
      createTutor(),
    ]);
    const cancel = (lessonId: string, now: Date) =>
      cancelLesson(
        { lessonId, actor: "guardian", actorUserId: guardian.userId, reason: null },
        now,
      );

    const first = await book(guardian, tutor);
    expect(await cancel(first.lessonId, NOW)).toMatchObject({
      ok: true,
      value: { feeCents: 0, refundCents: 0, refundId: null },
    });
    const second = await book(guardian, tutor);
    expect(second.lesson.discountCents).toBe(2400);

    await cancel(second.lessonId, hoursAfter(SLOT, -2));
    const third = await book(guardian, tutor, { startsAt: hoursAfter(SLOT, 24) });
    expect(third.lesson.discountCents).toBe(480);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(5000 - 1920);
  });

  it("refunds only what was paid for a discounted lesson", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000, welcomeOffer: true }),
      createTutor(),
    ]);
    await book(guardian, tutor);
    const second = await book(guardian, tutor, { startsAt: hoursAfter(SLOT, 2) });
    const result = await cancelLesson(
      { lessonId: second.lessonId, actor: "tutor", actorUserId: tutor.userId, reason: null },
      NOW,
    );
    expect(result).toMatchObject({ ok: true, value: { refundCents: 1920 } });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(5000);
  });

  it("is not given to a family it was withdrawn from", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    expect((await book(guardian, tutor)).lesson.discountCents).toBe(0);
  });
});

describe("promo codes", () => {
  it("lowers the price once per family and records which code did it", async () => {
    const [guardian, tutor, code] = await Promise.all([
      createGuardian({ creditCents: 9000 }),
      createTutor(),
      promo(),
    ]);
    const first = await book(guardian, tutor, { promoCode: " ruduo " });
    expect(first.lesson).toMatchObject({
      discountCents: 1200,
      discountSource: "promo",
      promoCodeId: code.id,
      tutorPayoutCents: 1800,
    });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(7800);

    const again = await bookLesson(
      { ...bookingInput(guardian, tutor), startsAt: hoursAfter(SLOT, 2), promoCode: "RUDUO" },
      NOW,
    );
    expect(again).toEqual({ ok: false, error: "promo_invalid" });
    expect(await db.select().from(s.lessons)).toHaveLength(1);
    expect(await listPromoCodes()).toMatchObject([
      { code: "RUDUO", redemptions: 1, discountGivenCents: 1200 },
    ]);
  });

  it("rejects unknown, expired, exhausted and switched-off codes", async () => {
    const [guardian, other, tutor, code] = await Promise.all([
      createGuardian({ creditCents: 9000 }),
      createGuardian({ creditCents: 9000 }),
      createTutor(),
      promo({ maxRedemptions: 1, validUntil: hoursAfter(NOW, 48) }),
    ]);
    const usable = (guardianId: string, now = NOW, value = "RUDUO") =>
      findUsablePromo(db, { code: value, guardianId, now });

    expect(await usable(guardian.guardianId, NOW, "NERA")).toBeNull();
    expect(await usable(guardian.guardianId, NOW, "x; drop table")).toBeNull();
    expect(await usable(guardian.guardianId, hoursAfter(NOW, 49))).toBeNull();
    expect(await usable(guardian.guardianId)).toMatchObject({ percentOff: 50 });

    await book(guardian, tutor, { promoCode: "RUDUO" });
    expect(await usable(other.guardianId)).toBeNull();

    // A lesson that does not go ahead gives its use of the code back.
    const [lesson] = await db.select().from(s.lessons);
    await cancelLesson(
      { lessonId: lesson!.id, actor: "guardian", actorUserId: guardian.userId, reason: null },
      NOW,
    );
    expect(await usable(other.guardianId)).not.toBeNull();

    expect(
      await setPromoCodeActive({
        promoCodeId: code.id,
        active: false,
        adminUserId: code.adminUserId,
      }),
    ).toBe(true);
    expect(await usable(other.guardianId)).toBeNull();
    const audit = await db.select({ action: s.auditLog.action }).from(s.auditLog);
    expect(audit.map((row) => row.action)).toEqual(["promo.created", "promo.deactivated"]);
  });

  it("refuses a second code with the same name", async () => {
    const { adminUserId } = await promo();
    expect(
      await createPromoCode({
        code: "ruduo",
        percentOff: null,
        amountOffCents: 500,
        validUntil: null,
        maxRedemptions: null,
        perFamilyLimit: 1,
        adminUserId,
      }),
    ).toEqual({ ok: false, error: "code_taken" });
  });

  it("is left unspent when the welcome offer is better", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ welcomeOffer: true }),
      createTutor(),
      promo(),
    ]);
    const quote = await quoteLessons(db, {
      guardianId: guardian.guardianId,
      pricesCents: [2400],
      promoCode: "RUDUO",
      now: NOW,
    });
    expect(quote).toMatchObject({
      lessons: [{ discountCents: 2400, source: "welcome" }],
      promoRejected: false,
      welcomeLessonsLeft: 4,
    });
    const { lesson } = await book(guardian, tutor, { promoCode: "RUDUO" });
    expect(lesson).toMatchObject({ discountSource: "welcome", promoCodeId: null });
  });
});
