import { asc, eq, and } from "drizzle-orm";
import type { CancellationActor } from "@/domain/cancellation";
import { chargedCents } from "@/domain/pricing";
import type { Executor } from "@/server/db/client";
import { lessons } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";
import { lessonEmailProps, lessonRecipients, loadLessonContext } from "./context";

type EmailIds = (string | null)[];

export async function queueBookingConfirmed(
  executor: Executor,
  lessonId: string,
): Promise<EmailIds> {
  const context = await loadLessonContext(executor, lessonId);
  if (!context) return [];
  return Promise.all(
    lessonRecipients(context).map((recipient) =>
      queueEmail(executor, {
        template: "booking_confirmed",
        to: recipient.email,
        userId: recipient.userId,
        dedupeKey: `booking_confirmed:${lessonId}:${recipient.to}`,
        props: {
          ...lessonEmailProps(context),
          to: recipient.to,
          name: recipient.name,
          priceCents: chargedCents(context.lesson),
          manageUrl: absoluteUrl({ pathname: recipient.route, params: { id: lessonId } }),
        },
      }),
    ),
  );
}

/** One email per party for a whole series, listing every lesson that is going ahead. */
export async function queueSeriesConfirmed(
  executor: Executor,
  seriesId: string,
): Promise<EmailIds> {
  const confirmed = await executor
    .select({
      lessonId: lessons.id,
      startsAt: lessons.startsAt,
      endsAt: lessons.endsAt,
      priceCents: lessons.priceCents,
      discountCents: lessons.discountCents,
    })
    .from(lessons)
    .where(and(eq(lessons.seriesId, seriesId), eq(lessons.status, "confirmed")))
    .orderBy(asc(lessons.startsAt));
  const first = confirmed[0];
  const context = first ? await loadLessonContext(executor, first.lessonId) : null;
  if (!context) return [];
  const {
    lessonId: _lessonId,
    startsAt: _startsAt,
    endsAt: _endsAt,
    ...shared
  } = lessonEmailProps(context);

  return Promise.all(
    lessonRecipients(context).map((recipient) =>
      queueEmail(executor, {
        template: "series_confirmed",
        to: recipient.email,
        userId: recipient.userId,
        dedupeKey: `series_confirmed:${seriesId}:${recipient.to}`,
        props: {
          ...shared,
          to: recipient.to,
          name: recipient.name,
          lessons: confirmed.map((lesson) => ({
            lessonId: lesson.lessonId,
            startsAt: lesson.startsAt.toISOString(),
            endsAt: lesson.endsAt.toISOString(),
          })),
          totalCents: confirmed.reduce((sum, lesson) => sum + chargedCents(lesson), 0),
          listUrl: absoluteUrl(recipient.to === "tutor" ? "/teach/lessons" : "/account/lessons"),
        },
      }),
    ),
  );
}

export async function queueLessonCancelled(
  executor: Executor,
  lessonId: string,
  cancelledBy: CancellationActor,
  reason: string | null,
): Promise<EmailIds> {
  const context = await loadLessonContext(executor, lessonId);
  if (!context) return [];
  return Promise.all(
    lessonRecipients(context).map((recipient) =>
      queueEmail(executor, {
        template: "lesson_cancelled",
        to: recipient.email,
        userId: recipient.userId,
        dedupeKey: `lesson_cancelled:${lessonId}:${recipient.to}`,
        props: {
          ...lessonEmailProps(context),
          to: recipient.to,
          name: recipient.name,
          cancelledBy,
          reason: reason ?? undefined,
          priceCents: chargedCents(context.lesson),
          feeCents: context.lesson.cancellationFeeCents,
        },
      }),
    ),
  );
}

export async function queueLessonRescheduled(
  executor: Executor,
  lessonId: string,
  previousStartsAt: Date,
  sequence: number,
): Promise<EmailIds> {
  const context = await loadLessonContext(executor, lessonId);
  if (!context) return [];
  return Promise.all(
    lessonRecipients(context).map((recipient) =>
      queueEmail(executor, {
        template: "lesson_rescheduled",
        to: recipient.email,
        userId: recipient.userId,
        props: {
          ...lessonEmailProps(context),
          to: recipient.to,
          name: recipient.name,
          previousStartsAt: previousStartsAt.toISOString(),
          sequence,
          manageUrl: absoluteUrl({ pathname: recipient.route, params: { id: lessonId } }),
        },
      }),
    ),
  );
}

/** One reminder per lesson, recipient, lead time and start time. Rescheduling re-arms it. */
export async function queueLessonReminder(
  executor: Executor,
  lessonId: string,
  hoursBefore: number,
): Promise<EmailIds> {
  const context = await loadLessonContext(executor, lessonId);
  if (!context) return [];
  const startKey = context.lesson.startsAt.getTime();
  return Promise.all(
    lessonRecipients(context).map((recipient) =>
      queueEmail(executor, {
        template: "lesson_reminder",
        to: recipient.email,
        userId: recipient.userId,
        dedupeKey: `lesson_reminder:${hoursBefore}h:${lessonId}:${startKey}:${recipient.to}`,
        props: {
          ...lessonEmailProps(context),
          to: recipient.to,
          name: recipient.name,
          hoursBefore,
          manageUrl: absoluteUrl({ pathname: recipient.route, params: { id: lessonId } }),
        },
      }),
    ),
  );
}
