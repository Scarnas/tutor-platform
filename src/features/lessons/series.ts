import { and, asc, count, eq, gt, inArray, lte } from "drizzle-orm";
import { chargedCents } from "@/domain/pricing";
import { addLedgerEntry } from "@/features/billing/ledger";
import { db, type Executor, type Transaction } from "@/server/db/client";
import { isExclusionViolation } from "@/server/db/errors";
import { lessons } from "@/server/db/schema";
import { queueSeriesConfirmed } from "./notifications";

/**
 * Spends a series' card payment on its lessons once the money is in the balance. A lesson
 * whose hold lapsed is revived unless its time has since gone to someone else; that lesson is
 * skipped and its share simply stays in the family's balance.
 */
export async function confirmSeriesLessons(
  tx: Transaction,
  seriesId: string,
): Promise<{ confirmed: number; lost: number; emailEventIds: (string | null)[] }> {
  const pending = await tx
    .select()
    .from(lessons)
    .where(and(eq(lessons.seriesId, seriesId), inArray(lessons.status, ["requested", "expired"])))
    .orderBy(asc(lessons.startsAt))
    .for("update");

  let confirmed = 0;
  for (const lesson of pending) {
    try {
      await tx.transaction(async (savepoint) => {
        await savepoint
          .update(lessons)
          .set({ status: "confirmed", holdExpiresAt: null })
          .where(eq(lessons.id, lesson.id));
      });
    } catch (error) {
      if (!isExclusionViolation(error)) throw error;
      continue;
    }
    confirmed += 1;
    const cents = chargedCents(lesson);
    if (cents > 0) {
      await addLedgerEntry(tx, {
        guardianId: lesson.guardianId,
        lessonId: lesson.id,
        deltaCents: -cents,
        reason: "lesson_booking",
      });
    }
  }
  return {
    confirmed,
    lost: pending.length - confirmed,
    emailEventIds: confirmed > 0 ? await queueSeriesConfirmed(tx, seriesId) : [],
  };
}

/** Where a lesson stands in its series: "2 of 4". Lessons that did not go ahead still count. */
export async function seriesPosition(
  executor: Executor,
  lesson: { seriesId: string | null; startsAt: Date },
): Promise<{ position: number; total: number } | null> {
  if (!lesson.seriesId) return null;
  const inSeries = eq(lessons.seriesId, lesson.seriesId);
  const [[upTo], [all]] = await Promise.all([
    executor
      .select({ total: count() })
      .from(lessons)
      .where(and(inSeries, lte(lessons.startsAt, lesson.startsAt))),
    executor.select({ total: count() }).from(lessons).where(inSeries),
  ]);
  return { position: upTo?.total ?? 1, total: all?.total ?? 1 };
}

/** The lessons of a series that are still ahead and can be cancelled, soonest first. */
export async function listRemainingSeriesLessons(seriesId: string, now: Date) {
  return db
    .select({
      id: lessons.id,
      guardianId: lessons.guardianId,
      tutorProfileId: lessons.tutorProfileId,
      studentProfileId: lessons.studentProfileId,
    })
    .from(lessons)
    .where(
      and(
        eq(lessons.seriesId, seriesId),
        inArray(lessons.status, ["requested", "confirmed"]),
        gt(lessons.startsAt, now),
      ),
    )
    .orderBy(asc(lessons.startsAt));
}
