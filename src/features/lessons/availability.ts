import { and, eq, gt, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { policy } from "@/config/policy";
import {
  computeBookableSlots,
  isSlotBookable,
  type AvailabilityInput,
  type SlotSettings,
} from "@/domain/availability";
import { SLOT_HOLDING_STATUSES } from "@/domain/lesson-status";
import { addDays, isoDateInZone, zonedTimeToInstant } from "@/domain/time";
import type { Executor } from "@/server/db/client";
import { availabilityExceptions, availabilityRules, lessons } from "@/server/db/schema";

/** `extraDays` reaches past the usual horizon, for the later lessons of a weekly series. */
export function slotSettings(durationMinutes: number, extraDays = 0): SlotSettings {
  const { slotStepMinutes, minLeadHours, maxAdvanceDays } = policy.booking;
  return {
    durationMinutes,
    stepMinutes: slotStepMinutes,
    minLeadHours,
    maxAdvanceDays: maxAdvanceDays + extraDays,
  };
}

/**
 * Everything the availability calculation needs for one tutor: weekly rules, exceptions and
 * the lessons already holding time. An unpaid hold counts only until it expires.
 */
export async function loadAvailability(
  executor: Executor,
  tutorProfileId: string,
  now: Date,
  options: { ignoreLessonId?: string; extraDays?: number } = {},
): Promise<AvailabilityInput> {
  const timeZone = policy.timeZone;
  const firstDate = isoDateInZone(now, timeZone);
  const lastDate = addDays(firstDate, policy.booking.maxAdvanceDays + (options.extraDays ?? 0));
  const windowStart = zonedTimeToInstant(firstDate, 0, timeZone);
  const windowEnd = zonedTimeToInstant(addDays(lastDate, 1), 0, timeZone);

  const [rules, exceptions, busy] = await Promise.all([
    executor
      .select({
        weekday: availabilityRules.weekday,
        startMinute: availabilityRules.startMinute,
        endMinute: availabilityRules.endMinute,
        weeks: availabilityRules.weeks,
      })
      .from(availabilityRules)
      .where(eq(availabilityRules.tutorProfileId, tutorProfileId)),
    executor
      .select({
        date: availabilityExceptions.date,
        kind: availabilityExceptions.kind,
        startMinute: availabilityExceptions.startMinute,
        endMinute: availabilityExceptions.endMinute,
      })
      .from(availabilityExceptions)
      .where(
        and(
          eq(availabilityExceptions.tutorProfileId, tutorProfileId),
          gt(availabilityExceptions.date, addDays(firstDate, -1)),
          lt(availabilityExceptions.date, addDays(lastDate, 1)),
        ),
      ),
    executor
      .select({ start: lessons.startsAt, end: lessons.endsAt })
      .from(lessons)
      .where(
        and(
          eq(lessons.tutorProfileId, tutorProfileId),
          inArray(lessons.status, [...SLOT_HOLDING_STATUSES]),
          or(
            ne(lessons.status, "requested"),
            isNull(lessons.holdExpiresAt),
            gt(lessons.holdExpiresAt, now),
          ),
          lt(lessons.startsAt, windowEnd),
          gt(lessons.endsAt, windowStart),
          options.ignoreLessonId ? ne(lessons.id, options.ignoreLessonId) : undefined,
        ),
      ),
  ]);

  return { rules, exceptions, busy, timeZone };
}

export async function listBookableSlots(
  executor: Executor,
  tutorProfileId: string,
  durationMinutes: number,
  now: Date,
  options: { ignoreLessonId?: string } = {},
): Promise<Date[]> {
  const input = await loadAvailability(executor, tutorProfileId, now, options);
  return computeBookableSlots(input, slotSettings(durationMinutes), now);
}

export async function canBookSlot(
  executor: Executor,
  tutorProfileId: string,
  startsAt: Date,
  durationMinutes: number,
  now: Date,
  options: { ignoreLessonId?: string } = {},
): Promise<boolean> {
  const input = await loadAvailability(executor, tutorProfileId, now, options);
  return isSlotBookable(input, slotSettings(durationMinutes), now, startsAt);
}
