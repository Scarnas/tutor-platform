import { asc, eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getBalanceCents } from "@/features/billing/ledger";
import { handlePaymentEvent } from "@/features/billing/payments";
import { bookLesson, expireStaleHolds } from "@/features/lessons/booking";
import { cancelLesson } from "@/features/lessons/changes";
import { listRemainingSeriesLessons, seriesPosition } from "@/features/lessons/series";
import { closeDatabase, db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { setPaymentProviderForTesting } from "@/server/payments";
import { bookingInput, createGuardian, createTutor, NOW, resetDatabase, SLOT } from "./fixtures";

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
const allLessons = () => db.select().from(s.lessons).orderBy(asc(s.lessons.startsAt));
const paid = (sessionId: string) =>
  ({ kind: "checkout_completed", eventId: "evt_1", sessionId, providerPaymentId: "pi_1" }) as const;

type Family = Awaited<ReturnType<typeof createGuardian>>;
type Tutor = Awaited<ReturnType<typeof createTutor>>;
const series = (
  guardian: Family,
  tutor: Tutor,
  overrides: Partial<Parameters<typeof bookLesson>[0]> = {},
) => bookLesson({ ...bookingInput(guardian, tutor), weeks: 4, ...overrides }, NOW);

describe("a weekly series paid from balance", () => {
  it("books the same Vilnius time every week, across the clock change", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 10_000 }),
      createTutor(),
    ]);
    const result = await series(guardian, tutor);
    expect(result.ok).toBe(true);

    const lessons = await allLessons();
    // 10:00 in Vilnius each Thursday: UTC+3 until 25 October, UTC+2 after it.
    expect(lessons.map((lesson) => lesson.startsAt.toISOString())).toEqual([
      "2026-10-15T07:00:00.000Z",
      "2026-10-22T07:00:00.000Z",
      "2026-10-29T08:00:00.000Z",
      "2026-11-05T08:00:00.000Z",
    ]);
    expect(new Set(lessons.map((lesson) => lesson.seriesId)).size).toBe(1);
    expect(lessons.every((lesson) => lesson.status === "confirmed")).toBe(true);

    const ledger = await db.select().from(s.packageCredits);
    expect(ledger.filter((entry) => entry.reason === "lesson_booking")).toHaveLength(4);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(10_000 - 4 * 2400);

    const emails = await db.select().from(s.emailEvents);
    expect(emails.map((email) => email.template)).toEqual(["series_confirmed", "series_confirmed"]);
    expect(emails[0]?.payload).toMatchObject({ totalCents: 9600 });
    expect((emails[0]?.payload.lessons as unknown[]).length).toBe(4);

    expect(await seriesPosition(db, lessons[2]!)).toEqual({ position: 3, total: 4 });
  });

  it("books nothing when one of the weeks is taken, and names that week", async () => {
    const [guardian, other, tutor] = await Promise.all([
      createGuardian({ creditCents: 10_000 }),
      createGuardian({ creditCents: 10_000 }),
      createTutor(),
    ]);
    const thirdWeek = new Date("2026-10-29T08:00:00.000Z");
    await bookLesson(bookingInput(other, tutor, { startsAt: thirdWeek }), NOW);

    expect(await series(guardian, tutor)).toEqual({
      ok: false,
      error: "series_unavailable",
      unavailable: [thirdWeek],
    });
    expect(await allLessons()).toHaveLength(1);
    expect(await db.select().from(s.lessonSeries)).toHaveLength(0);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(10_000);
  });

  it("needs the balance to cover the whole series", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 9000 }),
      createTutor(),
    ]);
    expect(await series(guardian, tutor)).toMatchObject({
      ok: false,
      error: "insufficient_credit",
    });
    expect(await allLessons()).toHaveLength(0);
  });

  it("applies the welcome offer to the lessons in order", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 10_000, welcomeOffer: true }),
      createTutor(),
    ]);
    await series(guardian, tutor, { weeks: 5 });
    expect((await allLessons()).map((lesson) => lesson.discountCents)).toEqual([
      2400, 480, 480, 480, 0,
    ]);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(10_000 - 3 * 1920 - 2400);
  });

  it("lets each lesson be cancelled on its own terms", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 10_000 }),
      createTutor(),
    ]);
    await series(guardian, tutor);
    const lessons = await allLessons();
    const seriesId = lessons[0]!.seriesId!;
    const now = hoursAfter(SLOT, -2);
    expect(await listRemainingSeriesLessons(seriesId, now)).toHaveLength(4);

    for (const lesson of lessons) {
      await cancelLesson(
        { lessonId: lesson.id, actor: "guardian", actorUserId: guardian.userId, reason: null },
        now,
      );
    }
    // The first is two hours away and keeps its fee; the other three come back in full.
    expect((await allLessons()).map((lesson) => lesson.cancellationFeeCents)).toEqual([
      2400, 0, 0, 0,
    ]);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(10_000 - 2400);
    expect(await listRemainingSeriesLessons(seriesId, now)).toHaveLength(0);
  });

  it("refuses more weeks than the policy allows", async () => {
    const [guardian, tutor] = await Promise.all([createGuardian(), createTutor()]);
    expect(await series(guardian, tutor, { weeks: 7 })).toEqual({
      ok: false,
      error: "invalid_weeks",
    });
  });
});

describe("a weekly series paid by card", () => {
  async function cardSeries() {
    const [guardian, tutor] = await Promise.all([createGuardian(), createTutor()]);
    const result = await series(guardian, tutor, { weeks: 3, paymentMethod: "card" });
    if (!result.ok) throw new Error(result.error);
    const [payment] = await db.select().from(s.payments);
    return { guardian, tutor, result: result.value, payment: payment! };
  }

  it("holds every week under one payment for the total", async () => {
    const { result, payment } = await cardSeries();
    expect(result.checkoutUrl).toBe("https://checkout.stripe.com/c/pay/test");
    expect(payment).toMatchObject({ amountCents: 7200, status: "pending", lessonId: null });
    const lessons = await allLessons();
    expect(lessons.map((lesson) => lesson.status)).toEqual(["requested", "requested", "requested"]);
    expect(lessons.every((lesson) => lesson.holdExpiresAt !== null)).toBe(true);
    expect(await db.select().from(s.emailEvents)).toHaveLength(0);
  });

  it("confirms every lesson when the payment arrives and leaves the balance at zero", async () => {
    const { guardian, payment } = await cardSeries();
    const outcome = await handlePaymentEvent("stripe", paid(payment.providerSessionId!), NOW);

    expect(outcome.status).toBe("processed");
    const lessons = await allLessons();
    expect(lessons.map((lesson) => lesson.status)).toEqual(["confirmed", "confirmed", "confirmed"]);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(0);
    const templates = (await db.select().from(s.emailEvents)).map((email) => email.template);
    expect(templates.toSorted()).toEqual(["receipt", "series_confirmed", "series_confirmed"]);

    // Delivered twice, the event changes nothing the second time.
    expect((await handlePaymentEvent("stripe", paid(payment.providerSessionId!), NOW)).status).toBe(
      "duplicate",
    );
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(0);
  });

  it("refunds a cancelled lesson to the balance", async () => {
    const { guardian, payment } = await cardSeries();
    await handlePaymentEvent("stripe", paid(payment.providerSessionId!), NOW);
    const [first] = await allLessons();
    const result = await cancelLesson(
      { lessonId: first!.id, actor: "guardian", actorUserId: guardian.userId, reason: null },
      NOW,
    );
    expect(result).toMatchObject({ ok: true, value: { refundCents: 2400, refundId: null } });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(2400);
  });

  it("releases every week when the payment never comes", async () => {
    await cardSeries();
    expect(await expireStaleHolds(hoursAfter(NOW, 1))).toBe(3);
    expect((await allLessons()).every((lesson) => lesson.status === "expired")).toBe(true);
  });

  it("keeps the share of a week that was lost while paying in the balance", async () => {
    const { guardian, tutor, payment } = await cardSeries();
    await expireStaleHolds(hoursAfter(NOW, 1));
    const other = await createGuardian({ creditCents: 5000 });
    const secondWeek = new Date("2026-10-22T07:00:00.000Z");
    const taken = await bookLesson(
      bookingInput(other, tutor, { startsAt: secondWeek }),
      hoursAfter(NOW, 1),
    );
    expect(taken.ok).toBe(true);

    await handlePaymentEvent("stripe", paid(payment.providerSessionId!), hoursAfter(NOW, 2));
    const mine = (await allLessons()).filter((lesson) => lesson.guardianId === guardian.guardianId);
    expect(mine.map((lesson) => lesson.status)).toEqual(["confirmed", "expired", "confirmed"]);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(2400);
    const [email] = await db
      .select()
      .from(s.emailEvents)
      .where(eq(s.emailEvents.template, "series_confirmed"));
    expect((email?.payload.lessons as unknown[]).length).toBe(2);
  });
});
