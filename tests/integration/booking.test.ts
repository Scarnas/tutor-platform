import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { getBalanceCents } from "@/features/billing/ledger";
import { bookLesson, expireStaleHolds } from "@/features/lessons/booking";
import { cancelLesson, closeLesson, rescheduleLesson } from "@/features/lessons/changes";
import { closeDatabase, db } from "@/server/db/client";
import { isExclusionViolation } from "@/server/db/errors";
import { emailEvents, lessons } from "@/server/db/schema";
import { setPaymentProviderForTesting } from "@/server/payments";
import type { PaymentProvider } from "@/server/payments/provider";
import { bookingInput, createGuardian, createTutor, NOW, resetDatabase, SLOT } from "./fixtures";

const fakeProvider: PaymentProvider = {
  name: "stripe",
  createCheckout: async ({ paymentId }) => ({
    sessionId: `cs_test_${paymentId}`,
    url: `https://checkout.stripe.test/${paymentId}`,
  }),
  refund: async ({ idempotencyKey }) => ({ refundId: `re_${idempotencyKey}` }),
  parseWebhook: async () => {
    throw new Error("not used");
  },
};

beforeEach(async () => {
  await resetDatabase();
  setPaymentProviderForTesting(fakeProvider);
});
afterAll(closeDatabase);

const hoursAfter = (date: Date, hours: number) => new Date(date.getTime() + hours * 3_600_000);

describe("bookLesson", () => {
  it("confirms a lesson paid from balance and debits the ledger", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    const result = await bookLesson(bookingInput(guardian, tutor), NOW);

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, result.value.lessonId));
    expect(lesson).toMatchObject({ status: "confirmed", priceCents: 2400, tutorPayoutCents: 1800 });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(2600);

    const emails = await db.select({ template: emailEvents.template }).from(emailEvents);
    expect(emails.map((email) => email.template)).toEqual([
      "booking_confirmed",
      "booking_confirmed",
    ]);
  });

  it("rejects a booking the balance cannot cover and changes nothing", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 1000 }),
      createTutor(),
    ]);
    const result = await bookLesson(bookingInput(guardian, tutor), NOW);

    expect(result).toEqual({ ok: false, error: "insufficient_credit" });
    expect(await db.select().from(lessons)).toHaveLength(0);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(1000);
  });

  it("refuses times outside the tutor's availability, lead time and step grid", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 9000 }),
      createTutor(),
    ]);
    const attempt = (startsAt: Date) =>
      bookLesson(bookingInput(guardian, tutor, { startsAt }), NOW);

    expect(await attempt(new Date("2026-10-15T03:00:00Z"))).toEqual({
      ok: false,
      error: "slot_unavailable",
    });
    expect(await attempt(hoursAfter(NOW, 2))).toEqual({ ok: false, error: "slot_unavailable" });
    expect(await attempt(new Date("2026-10-15T07:10:00Z"))).toEqual({
      ok: false,
      error: "slot_unavailable",
    });
  });

  it("refuses a tutor who is not approved and a student outside the offered grades", async () => {
    const pending = await createTutor({ status: "pending" });
    const approved = await createTutor();
    const guardian = await createGuardian({ creditCents: 9000 });
    const young = await createGuardian({ creditCents: 9000, level: 3 });

    expect(await bookLesson(bookingInput(guardian, pending), NOW)).toEqual({
      ok: false,
      error: "tutor_unavailable",
    });
    expect(await bookLesson(bookingInput(young, approved), NOW)).toEqual({
      ok: false,
      error: "level_not_offered",
    });
  });

  it("refuses another guardian's student", async () => {
    const [owner, intruder, tutor] = await Promise.all([
      createGuardian({ creditCents: 9000 }),
      createGuardian({ creditCents: 9000 }),
      createTutor(),
    ]);
    const input = { ...bookingInput(intruder, tutor), studentProfileId: owner.studentProfileId };
    expect(await bookLesson(input, NOW)).toEqual({ ok: false, error: "student_not_found" });
  });

  it("lets exactly one of several concurrent bookings for the same slot succeed", async () => {
    const tutor = await createTutor();
    const guardians = await Promise.all(
      Array.from({ length: 6 }, () => createGuardian({ creditCents: 5000 })),
    );
    const results = await Promise.all(
      guardians.map((guardian) => bookLesson(bookingInput(guardian, tutor), NOW)),
    );

    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(
      results.filter((result) => !result.ok && result.error === "slot_unavailable"),
    ).toHaveLength(5);
    expect(await db.select().from(lessons)).toHaveLength(1);

    const balances = await Promise.all(guardians.map((g) => getBalanceCents(db, g.guardianId)));
    expect(balances.filter((balance) => balance === 2600)).toHaveLength(1);
    expect(balances.filter((balance) => balance === 5000)).toHaveLength(5);
  });

  it("is protected by the database even when application checks are bypassed", async () => {
    const [guardian, other, tutor] = await Promise.all([
      createGuardian(),
      createGuardian(),
      createTutor(),
    ]);
    const row = (g: typeof guardian, startsAt: Date) => ({
      tutorProfileId: tutor.tutorProfileId,
      studentProfileId: g.studentProfileId,
      guardianId: g.guardianId,
      subjectId: tutor.subjectId,
      startsAt,
      endsAt: hoursAfter(startsAt, 1),
      format: "online" as const,
      status: "confirmed" as const,
      paymentMethod: "credit" as const,
      priceCents: 2400,
      tutorPayoutCents: 1800,
    });
    await db.insert(lessons).values(row(guardian, SLOT));

    const overlapping = db.insert(lessons).values(row(other, hoursAfter(SLOT, 0.5)));
    await expect(overlapping).rejects.toSatisfy(isExclusionViolation);
    // A lesson that starts exactly when the first ends does not overlap.
    await expect(db.insert(lessons).values(row(other, hoursAfter(SLOT, 1)))).resolves.toBeDefined();
  });

  it("holds the slot for a card booking and frees it when the hold expires", async () => {
    const [guardian, other, tutor] = await Promise.all([
      createGuardian(),
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    const held = await bookLesson(bookingInput(guardian, tutor, { paymentMethod: "card" }), NOW);
    expect(held.ok && held.value.checkoutUrl).toMatch(/^https:\/\/checkout\.stripe\.test\//);

    expect(await bookLesson(bookingInput(other, tutor), hoursAfter(NOW, 0.25))).toEqual({
      ok: false,
      error: "slot_unavailable",
    });

    const afterHold = hoursAfter(NOW, 1);
    const retry = await bookLesson(bookingInput(other, tutor), afterHold);
    expect(retry.ok).toBe(true);
    const statuses = (await db.select({ status: lessons.status }).from(lessons)).map(
      (l) => l.status,
    );
    expect(statuses.toSorted()).toEqual(["confirmed", "expired"]);
  });

  it("releases stale holds from the scheduled job", async () => {
    const [guardian, tutor] = await Promise.all([createGuardian(), createTutor()]);
    await bookLesson(bookingInput(guardian, tutor, { paymentMethod: "card" }), NOW);
    expect(await expireStaleHolds(hoursAfter(NOW, 0.25))).toBe(0);
    expect(await expireStaleHolds(hoursAfter(NOW, 1))).toBe(1);
  });
});

describe("cancelLesson", () => {
  async function bookedLesson() {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    const result = await bookLesson(bookingInput(guardian, tutor), NOW);
    if (!result.ok) throw new Error(`Booking failed: ${result.error}`);
    return { guardian, tutor, lessonId: result.value.lessonId };
  }
  const cancel = (lessonId: string, actor: "guardian" | "tutor", userId: string, now: Date) =>
    cancelLesson({ lessonId, actor, actorUserId: userId, reason: null }, now);

  it("returns the full price to the balance when cancelled in time", async () => {
    const { guardian, lessonId } = await bookedLesson();
    const result = await cancel(lessonId, "guardian", guardian.userId, hoursAfter(SLOT, -25));

    expect(result).toMatchObject({ ok: true, value: { feeCents: 0, refundCents: 2400 } });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(5000);
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson).toMatchObject({ status: "cancelled_by_guardian", tutorPayoutCents: 0 });
  });

  it("keeps the price when the client cancels inside 24 hours", async () => {
    const { guardian, lessonId } = await bookedLesson();
    const result = await cancel(lessonId, "guardian", guardian.userId, hoursAfter(SLOT, -3));

    expect(result).toMatchObject({ ok: true, value: { feeCents: 2400, refundCents: 0 } });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(2600);
  });

  it("refunds in full when the tutor cancels late", async () => {
    const { guardian, tutor, lessonId } = await bookedLesson();
    const result = await cancel(lessonId, "tutor", tutor.userId, hoursAfter(SLOT, -3));

    expect(result).toMatchObject({ ok: true, value: { feeCents: 0, refundCents: 2400 } });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(5000);
  });

  it("cannot cancel twice or after the lesson has started", async () => {
    const { guardian, lessonId } = await bookedLesson();
    const early = hoursAfter(SLOT, -48);
    expect((await cancel(lessonId, "guardian", guardian.userId, early)).ok).toBe(true);
    expect(await cancel(lessonId, "guardian", guardian.userId, early)).toEqual({
      ok: false,
      error: "not_cancellable",
    });
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(5000);

    const second = await bookedLesson();
    expect(
      await cancel(second.lessonId, "guardian", second.guardian.userId, hoursAfter(SLOT, 0.1)),
    ).toEqual({
      ok: false,
      error: "not_cancellable",
    });
  });

  it("frees the slot for someone else", async () => {
    const { guardian, tutor, lessonId } = await bookedLesson();
    await cancel(lessonId, "guardian", guardian.userId, hoursAfter(NOW, 1));
    const other = await createGuardian({ creditCents: 5000 });
    expect((await bookLesson(bookingInput(other, tutor), hoursAfter(NOW, 2))).ok).toBe(true);
  });
});

describe("rescheduleLesson and closeLesson", () => {
  it("moves a lesson while changes are free and refuses afterwards", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    const booked = await bookLesson(bookingInput(guardian, tutor), NOW);
    if (!booked.ok) throw new Error(booked.error);
    const lessonId = booked.value.lessonId;
    const newSlot = hoursAfter(SLOT, 26);

    expect(
      (await rescheduleLesson({ lessonId, startsAt: newSlot, actor: "guardian" }, NOW)).ok,
    ).toBe(true);
    const [moved] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(moved?.startsAt).toEqual(newSlot);
    expect(moved?.endsAt).toEqual(hoursAfter(newSlot, 1));

    const late = hoursAfter(newSlot, -5);
    expect(
      await rescheduleLesson(
        { lessonId, startsAt: hoursAfter(newSlot, 24), actor: "guardian" },
        late,
      ),
    ).toEqual({ ok: false, error: "too_late" });
  });

  it("will not move a lesson onto another lesson", async () => {
    const tutor = await createTutor();
    const [first, second] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createGuardian({ creditCents: 5000 }),
    ]);
    await bookLesson(bookingInput(first, tutor), NOW);
    const other = await bookLesson(
      bookingInput(second, tutor, { startsAt: hoursAfter(SLOT, 2) }),
      NOW,
    );
    if (!other.ok) throw new Error(other.error);

    expect(
      await rescheduleLesson(
        { lessonId: other.value.lessonId, startsAt: hoursAfter(SLOT, 0.5), actor: "guardian" },
        NOW,
      ),
    ).toEqual({ ok: false, error: "slot_unavailable" });
  });

  it("completes a lesson only after it has ended", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    const booked = await bookLesson(bookingInput(guardian, tutor), NOW);
    if (!booked.ok) throw new Error(booked.error);
    const close = (now: Date) =>
      closeLesson(
        {
          lessonId: booked.value.lessonId,
          outcome: "completed",
          actor: { userId: tutor.userId, isAdmin: false },
        },
        now,
      );

    expect(await close(hoursAfter(SLOT, 0.5))).toEqual({ ok: false, error: "not_closable" });
    expect(await close(hoursAfter(SLOT, 1))).toEqual({ ok: true, value: null });
    expect(await close(hoursAfter(SLOT, 2))).toEqual({ ok: false, error: "not_closable" });
  });
});
