import { and, eq } from "drizzle-orm";
import { policy } from "@/config/policy";
import {
  decideCancellation,
  isWithinFreeWindow,
  type CancellationActor,
} from "@/domain/cancellation";
import { canCloseLesson, nextLessonStatus, type LessonEvent } from "@/domain/lesson-status";
import { err, ok, type Result } from "@/domain/result";
import { chargedCents } from "@/domain/pricing";
import { addMinutes } from "@/domain/time";
import { addLedgerEntry } from "@/features/billing/ledger";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db/client";
import { isExclusionViolation } from "@/server/db/errors";
import { lessonNotes, lessons, payments, refunds } from "@/server/db/schema";
import { canBookSlot } from "./availability";
import { queueLessonCancelled, queueLessonRescheduled } from "./notifications";

type EmailIds = (string | null)[];

const CANCEL_EVENT: Record<CancellationActor, LessonEvent> = {
  guardian: "cancel_by_guardian",
  tutor: "cancel_by_tutor",
  admin: "cancel_by_admin",
};

export type CancelResult = Result<
  { feeCents: number; refundCents: number; emailEventIds: EmailIds; refundId: string | null },
  "not_found" | "not_cancellable"
>;

/**
 * Cancels a lesson and settles the money in one transaction. A balance payment is returned to
 * the ledger at once; a card payment gets a pending refund row, which the caller then sends to
 * the provider (executeRefund) after the transaction commits.
 */
export async function cancelLesson(
  input: { lessonId: string; actor: CancellationActor; actorUserId: string; reason: string | null },
  now: Date = new Date(),
): Promise<CancelResult> {
  return db.transaction(async (tx) => {
    const [lesson] = await tx
      .select()
      .from(lessons)
      .where(eq(lessons.id, input.lessonId))
      .for("update");
    if (!lesson) return err("not_found");

    const next = nextLessonStatus(lesson.status, CANCEL_EVENT[input.actor]);
    if (!next.ok || now >= lesson.startsAt) return err("not_cancellable");

    const wasPaid = lesson.status === "confirmed";
    const outcome = wasPaid
      ? decideCancellation({
          actor: input.actor,
          startsAt: lesson.startsAt,
          now,
          // The fee and the refund are shares of what the family paid, not of the list price.
          priceCents: chargedCents(lesson),
          policy: policy.cancellation,
        })
      : { isFree: true, feeCents: 0, refundCents: 0 };

    await tx
      .update(lessons)
      .set({
        status: next.value,
        cancelledAt: now,
        cancellationReason: input.reason,
        cancellationFeeCents: outcome.feeCents,
        holdExpiresAt: null,
        tutorPayoutCents: 0,
      })
      .where(eq(lessons.id, lesson.id));

    let refundId: string | null = null;
    if (!wasPaid) {
      await tx
        .update(payments)
        .set({ status: "expired" })
        .where(and(eq(payments.lessonId, lesson.id), eq(payments.status, "pending")));
    } else if (outcome.refundCents > 0 && lesson.paymentMethod === "credit") {
      await addLedgerEntry(tx, {
        guardianId: lesson.guardianId,
        lessonId: lesson.id,
        deltaCents: outcome.refundCents,
        reason: "lesson_refund",
      });
    } else if (outcome.refundCents > 0) {
      const [payment] = await tx
        .select({ id: payments.id })
        .from(payments)
        .where(and(eq(payments.lessonId, lesson.id), eq(payments.status, "succeeded")))
        .limit(1);
      if (payment) {
        const [refund] = await tx
          .insert(refunds)
          .values({
            paymentId: payment.id,
            amountCents: outcome.refundCents,
            reason: `lesson_${next.value}`,
            createdByUserId: input.actorUserId,
          })
          .returning({ id: refunds.id });
        refundId = refund?.id ?? null;
      }
    }

    if (input.actor === "admin") {
      await recordAudit(tx, {
        actorUserId: input.actorUserId,
        action: "lesson.cancelled",
        entityType: "lesson",
        entityId: lesson.id,
        metadata: { refundCents: outcome.refundCents },
      });
    }

    const emailEventIds = wasPaid
      ? await queueLessonCancelled(tx, lesson.id, input.actor, input.reason)
      : [];
    return ok({
      feeCents: outcome.feeCents,
      refundCents: outcome.refundCents,
      emailEventIds,
      refundId,
    });
  });
}

export type RescheduleResult = Result<
  { emailEventIds: EmailIds },
  "not_found" | "not_reschedulable" | "too_late" | "slot_unavailable"
>;

/**
 * Moves a confirmed lesson to another free slot at the same price. A client may do this only
 * while changes are still free; the agency may do it at any time before the lesson.
 */
export async function rescheduleLesson(
  input: { lessonId: string; startsAt: Date; actor: "guardian" | "admin" },
  now: Date = new Date(),
): Promise<RescheduleResult> {
  try {
    return await db.transaction(async (tx) => {
      const [lesson] = await tx
        .select()
        .from(lessons)
        .where(eq(lessons.id, input.lessonId))
        .for("update");
      if (!lesson) return err("not_found");
      if (lesson.status !== "confirmed" || now >= lesson.startsAt) return err("not_reschedulable");
      if (
        input.actor === "guardian" &&
        !isWithinFreeWindow(lesson.startsAt, now, policy.cancellation)
      ) {
        return err("too_late");
      }

      const durationMinutes = (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 60_000;
      const free = await canBookSlot(
        tx,
        lesson.tutorProfileId,
        input.startsAt,
        durationMinutes,
        now,
        {
          ignoreLessonId: lesson.id,
        },
      );
      if (!free) return err("slot_unavailable");

      await tx
        .update(lessons)
        .set({ startsAt: input.startsAt, endsAt: addMinutes(input.startsAt, durationMinutes) })
        .where(eq(lessons.id, lesson.id));

      // The update count of a lesson is not stored; the update time gives calendar apps a
      // sequence number that always grows.
      const sequence = Math.floor(now.getTime() / 1000);
      return ok({
        emailEventIds: await queueLessonRescheduled(tx, lesson.id, lesson.startsAt, sequence),
      });
    });
  } catch (error) {
    if (isExclusionViolation(error)) return err("slot_unavailable");
    throw error;
  }
}

export type CloseResult = Result<null, "not_found" | "not_closable">;

/** Marks a lesson that has ended as completed or as a no-show. A no-show is still paid. */
export async function closeLesson(
  input: {
    lessonId: string;
    outcome: "completed" | "no_show";
    actor: { userId: string; isAdmin: boolean };
  },
  now: Date = new Date(),
): Promise<CloseResult> {
  return db.transaction(async (tx) => {
    const [lesson] = await tx
      .select()
      .from(lessons)
      .where(eq(lessons.id, input.lessonId))
      .for("update");
    if (!lesson) return err("not_found");

    const next = nextLessonStatus(
      lesson.status,
      input.outcome === "completed" ? "complete" : "mark_no_show",
    );
    if (!next.ok || !canCloseLesson(lesson.status, lesson.endsAt, now)) return err("not_closable");

    await tx
      .update(lessons)
      .set({ status: next.value, completedAt: now })
      .where(eq(lessons.id, lesson.id));

    if (input.actor.isAdmin) {
      await recordAudit(tx, {
        actorUserId: input.actor.userId,
        action: input.outcome === "completed" ? "lesson.completed" : "lesson.marked_no_show",
        entityType: "lesson",
        entityId: lesson.id,
      });
    }
    return ok(null);
  });
}

/** One note per lesson per author: saving again replaces the earlier text. */
export async function saveLessonNote(input: {
  lessonId: string;
  authorUserId: string;
  body: string;
  homework: string | null;
  sharedWithFamily: boolean;
}): Promise<void> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: lessonNotes.id })
      .from(lessonNotes)
      .where(
        and(
          eq(lessonNotes.lessonId, input.lessonId),
          eq(lessonNotes.authorUserId, input.authorUserId),
        ),
      )
      .limit(1);
    const values = {
      body: input.body,
      homework: input.homework,
      sharedWithFamily: input.sharedWithFamily,
    };
    if (existing) {
      await tx.update(lessonNotes).set(values).where(eq(lessonNotes.id, existing.id));
    } else {
      await tx
        .insert(lessonNotes)
        .values({ ...values, lessonId: input.lessonId, authorUserId: input.authorUserId });
    }
  });
}
