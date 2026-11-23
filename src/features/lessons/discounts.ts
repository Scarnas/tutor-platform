import { and, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { policy } from "@/config/policy";
import { resolveDiscount, welcomeLessonsLeft, type Discount } from "@/domain/discounts";
import { SLOT_HOLDING_STATUSES } from "@/domain/lesson-status";
import { findUsablePromo, type UsablePromo } from "@/features/promo/service";
import type { Executor } from "@/server/db/client";
import { guardians, lessons } from "@/server/db/schema";

/**
 * How many of a family's lessons have used the welcome offer, or null when the offer has been
 * withdrawn from them. Every lesson that holds time counts, and so does one the family
 * cancelled after the free-change deadline: otherwise the free lesson could be booked and
 * dropped at the last minute again and again.
 */
export async function welcomeLessonsUsed(
  executor: Executor,
  guardianId: string,
  now: Date,
): Promise<number | null> {
  const [guardian] = await executor
    .select({ enabled: guardians.welcomeOfferEnabled })
    .from(guardians)
    .where(eq(guardians.id, guardianId))
    .limit(1);
  if (!guardian?.enabled) return null;

  const hours = sql.raw(String(policy.cancellation.freeUntilHoursBefore));
  const holding = and(
    inArray(lessons.status, [...SLOT_HOLDING_STATUSES]),
    or(
      eq(lessons.status, "confirmed"),
      isNull(lessons.holdExpiresAt),
      gt(lessons.holdExpiresAt, now),
    ),
  );
  const cancelledLate = and(
    eq(lessons.status, "cancelled_by_guardian"),
    sql`${lessons.cancelledAt} > ${lessons.startsAt} - make_interval(hours => ${hours})`,
  );
  const [row] = await executor
    .select({ used: sql<number>`count(*)::int` })
    .from(lessons)
    .where(and(eq(lessons.guardianId, guardianId), or(holding, cancelledLate)));
  return row?.used ?? 0;
}

export type LessonQuote = Discount & {
  promo: UsablePromo | null;
  /** A code was given but cannot be used by this family now. */
  promoRejected: boolean;
  /** Lessons the welcome offer still covers, this one included. */
  welcomeLessonsLeft: number;
};

/**
 * The discount a family gets on lessons booked now, in order. `skipWelcome` shifts the welcome
 * offer along, for the later lessons of a series. Call it under the guardian lock when the
 * result decides what is charged.
 */
export async function quoteLessons(
  executor: Executor,
  input: {
    guardianId: string;
    pricesCents: readonly number[];
    promoCode: string | null;
    now: Date;
    lock?: boolean;
  },
): Promise<{ lessons: Discount[] } & Omit<LessonQuote, keyof Discount>> {
  const [used, promo] = await Promise.all([
    welcomeLessonsUsed(executor, input.guardianId, input.now),
    input.promoCode
      ? findUsablePromo(executor, {
          code: input.promoCode,
          guardianId: input.guardianId,
          now: input.now,
          lock: input.lock,
        })
      : null,
  ]);
  // A code applies to one lesson of a booking: the first one it improves.
  let promoLeft = promo;
  const quoted = input.pricesCents.map((priceCents, index) => {
    const discount = resolveDiscount({
      priceCents,
      welcomeUsed: used === null ? null : used + index,
      offer: policy.welcomeOffer,
      promo: promoLeft,
    });
    if (discount.source === "promo") promoLeft = null;
    return discount;
  });
  return {
    lessons: quoted,
    promo,
    promoRejected: input.promoCode !== null && promo === null,
    welcomeLessonsLeft: used === null ? 0 : welcomeLessonsLeft(used, policy.welcomeOffer),
  };
}
