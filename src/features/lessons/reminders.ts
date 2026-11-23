import { and, eq, gt, lte } from "drizzle-orm";
import { policy } from "@/config/policy";
import { addMinutes } from "@/domain/time";
import { db } from "@/server/db/client";
import { lessons } from "@/server/db/schema";
import { queueLessonReminder } from "./notifications";

/** How long before the nominal reminder time a lesson becomes due, per lead time in hours. */
const WINDOW_MINUTES: Record<number, number> = { 24: 60, 1: 30 };

/**
 * Queues reminders for confirmed lessons entering a reminder window. Run every few minutes by
 * the worker. Each reminder has a dedupe key, so running it more often, or twice at once,
 * never sends a duplicate, and a lesson booked inside the window is simply not reminded.
 */
export async function queueDueReminders(now: Date): Promise<(string | null)[]> {
  const queued: (string | null)[] = [];
  for (const hoursBefore of policy.reminders.hoursBefore) {
    const latest = addMinutes(now, hoursBefore * 60);
    const earliest = addMinutes(latest, -(WINDOW_MINUTES[hoursBefore] ?? 30));
    const due = await db
      .select({ id: lessons.id })
      .from(lessons)
      .where(
        and(
          eq(lessons.status, "confirmed"),
          gt(lessons.startsAt, earliest),
          lte(lessons.startsAt, latest),
        ),
      );
    for (const lesson of due) {
      queued.push(...(await queueLessonReminder(db, lesson.id, hoursBefore)));
    }
  }
  return queued;
}
