/** Coarse time-of-week preferences a requester picks in the request form. */
export const SCHEDULE_SLOTS = [
  "weekday_morning",
  "weekday_afternoon",
  "weekday_evening",
  "weekend_morning",
  "weekend_afternoon",
] as const;
export type ScheduleSlot = (typeof SCHEDULE_SLOTS)[number];

type SlotWindow = { weekdays: readonly number[]; startMinute: number; endMinute: number };

const WEEKDAYS = [1, 2, 3, 4, 5] as const;
const WEEKEND = [6, 7] as const;

export const SCHEDULE_SLOT_WINDOWS: Record<ScheduleSlot, SlotWindow> = {
  weekday_morning: { weekdays: WEEKDAYS, startMinute: 8 * 60, endMinute: 12 * 60 },
  weekday_afternoon: { weekdays: WEEKDAYS, startMinute: 12 * 60, endMinute: 17 * 60 },
  weekday_evening: { weekdays: WEEKDAYS, startMinute: 17 * 60, endMinute: 21 * 60 },
  weekend_morning: { weekdays: WEEKEND, startMinute: 9 * 60, endMinute: 13 * 60 },
  weekend_afternoon: { weekdays: WEEKEND, startMinute: 13 * 60, endMinute: 19 * 60 },
};

export function isScheduleSlot(value: string): value is ScheduleSlot {
  return (SCHEDULE_SLOTS as readonly string[]).includes(value);
}
