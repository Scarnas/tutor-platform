import { and, eq, inArray, isNull, lt } from "drizzle-orm";
import { env } from "@/config/env";
import { policy } from "@/config/policy";
import { localizedPath } from "@/content/paths";
import { isSlotBookable } from "@/domain/availability";
import { chargedCents, lessonPriceCents, tutorPayoutCents } from "@/domain/pricing";
import { err, ok } from "@/domain/result";
import { addMinutes, weeklyOccurrences } from "@/domain/time";
import { addLedgerEntry, getBalanceCents, lockGuardian } from "@/features/billing/ledger";
import { openCheckout } from "@/features/billing/payments";
import { db, type Transaction } from "@/server/db/client";
import { isExclusionViolation } from "@/server/db/errors";
import {
  lessons,
  lessonSeries,
  packages,
  payments,
  requests,
  studentProfiles,
  subjects,
  tutorProfiles,
  tutorSubjects,
  users,
} from "@/server/db/schema";
import { getPaymentProvider } from "@/server/payments";
import { loadAvailability, slotSettings } from "./availability";
import { quoteLessons } from "./discounts";
import { queueBookingConfirmed, queueSeriesConfirmed } from "./notifications";

export type BookingInput = {
  guardianId: string;
  guardianEmail: string;
  studentProfileId: string;
  tutorSlug: string;
  subjectId: string;
  startsAt: Date;
  durationMinutes: number;
  format: "online" | "in_person";
  paymentMethod: "card" | "credit";
  /** More than one books the same weekday and time on that many consecutive weeks. */
  weeks?: number;
  /** As typed by the family; an unusable code rejects the booking so the price is no surprise. */
  promoCode?: string | null;
  locale: string;
  /** Description shown on the card checkout page. */
  checkoutDescription: string;
};

export type BookingError =
  | "tutor_unavailable"
  | "student_not_found"
  | "level_not_offered"
  | "format_not_offered"
  | "invalid_duration"
  | "invalid_weeks"
  | "slot_unavailable"
  | "series_unavailable"
  | "insufficient_credit"
  | "promo_invalid"
  | "card_payments_unavailable";

export type BookingResult =
  | {
      ok: true;
      value: {
        /** The first lesson, or the only one. */
        lessonId: string;
        lessonIds: string[];
        checkoutUrl: string | null;
        emailEventIds: (string | null)[];
      };
    }
  /** `unavailable` lists the weeks of a series that cannot be booked. */
  | { ok: false; error: BookingError; unavailable?: Date[] };

/** The offer key of the package that carries a series' card payment. Not a public offer. */
export const SERIES_PACKAGE_KEY = "series";

class BookingRejected extends Error {
  constructor(
    readonly code: BookingError,
    readonly unavailable?: Date[],
  ) {
    super(code);
  }
}

/** Releases unpaid holds on this tutor's calendar whose payment window has passed. */
async function releaseExpiredHolds(
  tx: Transaction,
  tutorProfileId: string,
  now: Date,
): Promise<void> {
  const released = await tx
    .update(lessons)
    .set({ status: "expired", holdExpiresAt: null })
    .where(
      and(
        eq(lessons.tutorProfileId, tutorProfileId),
        eq(lessons.status, "requested"),
        lt(lessons.holdExpiresAt, now),
      ),
    )
    .returning({ id: lessons.id });
  for (const lesson of released) {
    await tx
      .update(payments)
      .set({ status: "expired" })
      .where(and(eq(payments.lessonId, lesson.id), eq(payments.status, "pending")));
  }
}

/**
 * Books a lesson, or a weekly series of them.
 *
 * Paid from balance, lessons are confirmed at once. Paid by card, the time is held as
 * `requested` until the payment webhook confirms it or the hold expires. A lesson a discount
 * makes free moves no money.
 *
 * A series is all or nothing: if any week is taken, nothing is booked. Its card payment is a
 * balance top-up for the total that is spent on the lessons the moment it arrives
 * (`confirmSeriesLessons` in series.ts), so each lesson is then an ordinary balance-paid lesson and can be
 * cancelled and refunded on its own.
 *
 * Availability is checked here for a helpful error message, but the guarantee against double
 * booking is the exclusion constraint on the lessons table: of two concurrent inserts for
 * overlapping time, PostgreSQL lets exactly one commit.
 */
export async function bookLesson(
  input: BookingInput,
  now: Date = new Date(),
): Promise<BookingResult> {
  if (!policy.booking.lessonDurationsMinutes.some((minutes) => minutes === input.durationMinutes)) {
    return err("invalid_duration");
  }
  const weeks = input.weeks ?? 1;
  if (!Number.isInteger(weeks) || weeks < 1 || weeks > policy.booking.maxSeriesWeeks) {
    return err("invalid_weeks");
  }
  const isSeries = weeks > 1;
  const starts = weeklyOccurrences(input.startsAt, weeks, policy.timeZone);

  let booked: {
    lessonIds: string[];
    /** Set when a card payment has to be collected before anything is confirmed. */
    payment: { id: string; amountCents: number } | null;
    emailEventIds: (string | null)[];
  };
  try {
    booked = await db.transaction(async (tx) => {
      const [offer] = await tx
        .select({
          tutorProfileId: tutorProfiles.id,
          offersOnline: tutorProfiles.offersOnline,
          offersInPerson: tutorProfiles.offersInPerson,
          minLevel: tutorSubjects.minLevel,
          maxLevel: tutorSubjects.maxLevel,
          hourlyRateCents: tutorSubjects.hourlyRateCents,
        })
        .from(tutorProfiles)
        .innerJoin(users, eq(users.id, tutorProfiles.userId))
        .innerJoin(tutorSubjects, eq(tutorSubjects.tutorProfileId, tutorProfiles.id))
        .innerJoin(subjects, eq(subjects.id, tutorSubjects.subjectId))
        .where(
          and(
            eq(tutorProfiles.slug, input.tutorSlug),
            eq(tutorProfiles.status, "approved"),
            eq(users.status, "active"),
            eq(subjects.id, input.subjectId),
          ),
        )
        .limit(1);
      if (!offer) throw new BookingRejected("tutor_unavailable");

      const [student] = await tx
        .select({ level: studentProfiles.level })
        .from(studentProfiles)
        .where(
          and(
            eq(studentProfiles.id, input.studentProfileId),
            eq(studentProfiles.guardianId, input.guardianId),
            isNull(studentProfiles.archivedAt),
          ),
        )
        .limit(1);
      if (!student) throw new BookingRejected("student_not_found");
      if (student.level < offer.minLevel || student.level > offer.maxLevel) {
        throw new BookingRejected("level_not_offered");
      }
      const formatOffered = input.format === "online" ? offer.offersOnline : offer.offersInPerson;
      if (!formatOffered) throw new BookingRejected("format_not_offered");

      await releaseExpiredHolds(tx, offer.tutorProfileId, now);
      // The first lesson must be within the usual horizon; later weeks may reach past it.
      const extraDays = (weeks - 1) * 7;
      const availability = await loadAvailability(tx, offer.tutorProfileId, now, { extraDays });
      const bookable = (start: Date, reach: number) =>
        isSlotBookable(availability, slotSettings(input.durationMinutes, reach), now, start);
      if (!bookable(starts[0]!, 0)) throw new BookingRejected("slot_unavailable");
      const taken = starts.slice(1).filter((start) => !bookable(start, extraDays));
      if (taken.length > 0) throw new BookingRejected("series_unavailable", taken);

      // The lock orders this family's bookings: the balance and the welcome offer are both
      // read below, and two bookings at once must not each see the other's as unspent.
      await lockGuardian(tx, input.guardianId);
      const priceCents = lessonPriceCents(offer.hourlyRateCents, input.durationMinutes);
      const quote = await quoteLessons(tx, {
        guardianId: input.guardianId,
        pricesCents: starts.map(() => priceCents),
        promoCode: input.promoCode ?? null,
        now,
        lock: true,
      });
      if (quote.promoRejected) throw new BookingRejected("promo_invalid");
      const charges = quote.lessons.map((discount) =>
        chargedCents({ priceCents, discountCents: discount.discountCents }),
      );
      const totalCents = charges.reduce((sum, cents) => sum + cents, 0);

      const payByCredit = totalCents === 0 || input.paymentMethod === "credit";
      if (!payByCredit && !getPaymentProvider()) {
        throw new BookingRejected("card_payments_unavailable");
      }
      if (payByCredit && (await getBalanceCents(tx, input.guardianId)) < totalCents) {
        throw new BookingRejected("insufficient_credit");
      }

      const [matchedRequest] = await tx
        .select({ id: requests.id })
        .from(requests)
        .where(
          and(
            eq(requests.guardianId, input.guardianId),
            eq(requests.matchedTutorProfileId, offer.tutorProfileId),
            eq(requests.status, "matched"),
          ),
        )
        .limit(1);

      let seriesId: string | null = null;
      if (isSeries) {
        const [series] = await tx
          .insert(lessonSeries)
          .values({ guardianId: input.guardianId, tutorProfileId: offer.tutorProfileId, weeks })
          .returning({ id: lessonSeries.id });
        if (!series) throw new Error("Series insert returned no row");
        seriesId = series.id;
      }

      const inserted = await tx
        .insert(lessons)
        .values(
          starts.map((startsAt, index) => {
            const discount = quote.lessons[index]!;
            return {
              tutorProfileId: offer.tutorProfileId,
              studentProfileId: input.studentProfileId,
              guardianId: input.guardianId,
              subjectId: input.subjectId,
              requestId: matchedRequest?.id ?? null,
              seriesId,
              startsAt,
              endsAt: addMinutes(startsAt, input.durationMinutes),
              format: input.format,
              status: payByCredit ? ("confirmed" as const) : ("requested" as const),
              // A series paid by card is settled through the balance once the money arrives.
              paymentMethod: payByCredit || isSeries ? ("credit" as const) : ("card" as const),
              priceCents,
              discountCents: discount.discountCents,
              discountSource: discount.source,
              promoCodeId: discount.source === "promo" ? (quote.promo?.id ?? null) : null,
              tutorPayoutCents: tutorPayoutCents(
                priceCents,
                policy.pricing.agencyCommissionPercent,
              ),
              holdExpiresAt: payByCredit
                ? null
                : addMinutes(now, policy.booking.paymentHoldMinutes),
            };
          }),
        )
        .returning({ id: lessons.id, startsAt: lessons.startsAt });
      const lessonIds = inserted
        .toSorted((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
        .map((lesson) => lesson.id);
      if (lessonIds.length !== weeks) throw new Error("Lesson insert returned too few rows");

      if (payByCredit) {
        for (const [index, lessonId] of lessonIds.entries()) {
          const cents = charges[index]!;
          if (cents === 0) continue;
          await addLedgerEntry(tx, {
            guardianId: input.guardianId,
            lessonId,
            deltaCents: -cents,
            reason: "lesson_booking",
          });
        }
        const emailEventIds = seriesId
          ? await queueSeriesConfirmed(tx, seriesId)
          : await queueBookingConfirmed(tx, lessonIds[0]!);
        return { lessonIds, payment: null, emailEventIds };
      }

      let packageId: string | null = null;
      if (seriesId) {
        const [purchase] = await tx
          .insert(packages)
          .values({
            guardianId: input.guardianId,
            offerKey: SERIES_PACKAGE_KEY,
            seriesId,
            priceCents: totalCents,
            creditCents: totalCents,
          })
          .returning({ id: packages.id });
        if (!purchase) throw new Error("Package insert returned no row");
        packageId = purchase.id;
      }
      const [payment] = await tx
        .insert(payments)
        .values({
          guardianId: input.guardianId,
          lessonId: packageId ? null : lessonIds[0]!,
          packageId,
          provider: "stripe",
          amountCents: totalCents,
        })
        .returning({ id: payments.id });
      if (!payment) throw new Error("Payment insert returned no row");
      return { lessonIds, payment: { id: payment.id, amountCents: totalCents }, emailEventIds: [] };
    });
  } catch (error) {
    if (error instanceof BookingRejected) {
      return { ok: false, error: error.code, unavailable: error.unavailable };
    }
    if (isExclusionViolation(error))
      return err(isSeries ? "series_unavailable" : "slot_unavailable");
    throw error;
  }

  const firstLessonId = booked.lessonIds[0]!;
  const done = (checkoutUrl: string | null): BookingResult =>
    ok({
      lessonId: firstLessonId,
      lessonIds: booked.lessonIds,
      checkoutUrl,
      emailEventIds: booked.emailEventIds,
    });
  if (!booked.payment) return done(null);

  const afterCancel = isSeries
    ? localizedPath("/account/lessons")
    : localizedPath({ pathname: "/account/lessons/[id]", params: { id: firstLessonId } });
  const checkoutUrl = await openCheckout({
    paymentId: booked.payment.id,
    amountCents: booked.payment.amountCents,
    description: input.checkoutDescription,
    customerEmail: input.guardianEmail,
    cancelUrl: `${env.APP_URL}${afterCancel}`,
    expiresAt: addMinutes(now, policy.booking.paymentHoldMinutes),
    locale: input.locale,
  });
  if (!checkoutUrl) {
    await db
      .update(lessons)
      .set({ status: "expired", holdExpiresAt: null })
      .where(and(inArray(lessons.id, booked.lessonIds), eq(lessons.status, "requested")));
    return err("card_payments_unavailable");
  }
  return done(checkoutUrl);
}

/** Run by the worker: releases every unpaid hold whose payment window has passed. */
export async function expireStaleHolds(now: Date): Promise<number> {
  return db.transaction(async (tx) => {
    const released = await tx
      .update(lessons)
      .set({ status: "expired", holdExpiresAt: null })
      .where(and(eq(lessons.status, "requested"), lt(lessons.holdExpiresAt, now)))
      .returning({ id: lessons.id });
    for (const lesson of released) {
      await tx
        .update(payments)
        .set({ status: "expired" })
        .where(and(eq(payments.lessonId, lesson.id), eq(payments.status, "pending")));
    }
    return released.length;
  });
}
