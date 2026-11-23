import { TZDate } from "@date-fns/tz";

export type Interval = { start: Date; end: Date };
/** A calendar date with no time or zone, written YYYY-MM-DD. */
export type IsoDate = string;

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MINUTE_MS = 60_000;

export function parseIsoDate(date: IsoDate): { year: number; month: number; day: number } {
  const match = ISO_DATE.exec(date);
  if (!match) throw new RangeError(`Not an ISO date: ${date}`);
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
}

/**
 * The instant at which a wall clock in `timeZone` shows `minuteOfDay` on `date`.
 * A time skipped by the spring DST change resolves to the instant just after the gap;
 * a time repeated in autumn resolves to its first occurrence.
 */
export function zonedTimeToInstant(date: IsoDate, minuteOfDay: number, timeZone: string): Date {
  const { year, month, day } = parseIsoDate(date);
  const zoned = new TZDate(year, month - 1, day, 0, minuteOfDay, 0, 0, timeZone);
  return new Date(zoned.getTime());
}

export function isoDateInZone(instant: Date, timeZone: string): IsoDate {
  const zoned = new TZDate(instant.getTime(), timeZone);
  const month = String(zoned.getMonth() + 1).padStart(2, "0");
  const day = String(zoned.getDate()).padStart(2, "0");
  return `${zoned.getFullYear()}-${month}-${day}`;
}

/** Minutes past midnight on the wall clock of `timeZone` at `instant`. */
export function minuteOfDayInZone(instant: Date, timeZone: string): number {
  const zoned = new TZDate(instant.getTime(), timeZone);
  return zoned.getHours() * 60 + zoned.getMinutes();
}

/**
 * The same weekday and wall-clock time on `weeks` consecutive weeks, starting with `first`.
 * Built from calendar dates, so a lesson at 17:00 stays at 17:00 across a DST change.
 */
export function weeklyOccurrences(first: Date, weeks: number, timeZone: string): Date[] {
  const date = isoDateInZone(first, timeZone);
  const minute = minuteOfDayInZone(first, timeZone);
  return Array.from({ length: weeks }, (_, week) =>
    week === 0 ? first : zonedTimeToInstant(addDays(date, week * 7), minute, timeZone),
  );
}

/** ISO weekday (1 = Monday, 7 = Sunday) of a calendar date. */
export function isoWeekday(date: IsoDate): number {
  const { year, month, day } = parseIsoDate(date);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

export type WeekParity = "even" | "odd";

/** A Monday that starts an even week (ISO week 2 of 1970). Counting from it keeps 2026 in step
 * with ISO week numbers. */
const EVEN_WEEK_MONDAY = Date.UTC(1970, 0, 5);
const DAY_MS = 86_400_000;

/**
 * Whether the week holding a date is even or odd. Weeks are counted continuously from a fixed
 * Monday rather than by ISO week number, so even and odd weeks always alternate, also across a
 * year with 53 ISO weeks (2026 ends with week 53, and 2027 starts with week 1).
 */
export function weekParity(date: IsoDate): WeekParity {
  const { year, month, day } = parseIsoDate(date);
  const week = Math.floor((Date.UTC(year, month - 1, day) - EVEN_WEEK_MONDAY) / DAY_MS / 7);
  return week % 2 === 0 ? "even" : "odd";
}

export function addDays(date: IsoDate, days: number): IsoDate {
  const { year, month, day } = parseIsoDate(date);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** Every calendar date from `first` to `last`, inclusive. */
export function eachIsoDate(first: IsoDate, last: IsoDate): IsoDate[] {
  const dates: IsoDate[] = [];
  for (let date = first; date <= last; date = addDays(date, 1)) dates.push(date);
  return dates;
}

export function addMinutes(instant: Date, minutes: number): Date {
  return new Date(instant.getTime() + minutes * MINUTE_MS);
}

export function hoursBetween(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / (60 * MINUTE_MS);
}

/** Sorts intervals and joins the ones that touch or overlap. Empty intervals are dropped. */
export function mergeIntervals(intervals: readonly Interval[]): Interval[] {
  const sorted = intervals
    .filter((interval) => interval.end > interval.start)
    .toSorted((a, b) => a.start.getTime() - b.start.getTime());
  const merged: Interval[] = [];
  for (const interval of sorted) {
    const last = merged.at(-1);
    if (last && interval.start <= last.end) {
      if (interval.end > last.end) last.end = interval.end;
    } else {
      merged.push({ start: interval.start, end: interval.end });
    }
  }
  return merged;
}

/** Removes every part of `source` covered by `blocked`. */
export function subtractIntervals(
  source: readonly Interval[],
  blocked: readonly Interval[],
): Interval[] {
  const cuts = mergeIntervals(blocked);
  const remaining: Interval[] = [];
  for (const interval of mergeIntervals(source)) {
    let cursor = interval.start;
    for (const cut of cuts) {
      if (cut.end <= cursor) continue;
      if (cut.start >= interval.end) break;
      if (cut.start > cursor) remaining.push({ start: cursor, end: cut.start });
      if (cut.end > cursor) cursor = cut.end;
    }
    if (cursor < interval.end) remaining.push({ start: cursor, end: interval.end });
  }
  return remaining;
}
