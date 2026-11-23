import {
  addDays,
  addMinutes,
  eachIsoDate,
  isoDateInZone,
  isoWeekday,
  mergeIntervals,
  subtractIntervals,
  weekParity,
  zonedTimeToInstant,
  type Interval,
  type IsoDate,
} from "./time";

/** Which weeks a weekly window applies to. Students often have different even and odd weeks. */
export const RULE_WEEKS = ["every", "even", "odd"] as const;
export type RuleWeeks = (typeof RULE_WEEKS)[number];

export type WeeklyRule = {
  weekday: number;
  startMinute: number;
  endMinute: number;
  /** Every week when left out. */
  weeks?: RuleWeeks;
};

/** Whether a rule applies in the week holding `date`. */
export function ruleAppliesOn(rule: Pick<WeeklyRule, "weeks">, date: IsoDate): boolean {
  const weeks = rule.weeks ?? "every";
  return weeks === "every" || weeks === weekParity(date);
}

/** Two rules can clash only if there is a week in which both apply. */
function sharesWeeks(a: RuleWeeks = "every", b: RuleWeeks = "every"): boolean {
  return a === "every" || b === "every" || a === b;
}

export type DateException = {
  date: IsoDate;
  kind: "unavailable" | "extra";
  /** Both null on an `unavailable` exception blocks the whole day. */
  startMinute: number | null;
  endMinute: number | null;
};

export type AvailabilityInput = {
  rules: readonly WeeklyRule[];
  exceptions: readonly DateException[];
  /** Time already taken by lessons that hold a slot. */
  busy: readonly Interval[];
  timeZone: string;
};

export type SlotSettings = {
  durationMinutes: number;
  stepMinutes: number;
  minLeadHours: number;
  maxAdvanceDays: number;
};

const MINUTES_PER_DAY = 1440;
const MINUTE_MS = 60_000;

function windowOnDate(
  date: IsoDate,
  startMinute: number,
  endMinute: number,
  timeZone: string,
): Interval {
  return {
    start: zonedTimeToInstant(date, startMinute, timeZone),
    end: zonedTimeToInstant(date, endMinute, timeZone),
  };
}

/**
 * Free time between two calendar dates (inclusive), as instants.
 * Weekly rules and `extra` exceptions open time; `unavailable` exceptions and busy lessons
 * close it. Rules are wall-clock times, so a window keeps its local hours across DST changes.
 */
export function computeFreeIntervals(
  input: AvailabilityInput,
  firstDate: IsoDate,
  lastDate: IsoDate,
): Interval[] {
  const { rules, exceptions, busy, timeZone } = input;
  const open: Interval[] = [];
  const closed: Interval[] = [...busy];

  for (const date of eachIsoDate(firstDate, lastDate)) {
    const weekday = isoWeekday(date);
    for (const rule of rules) {
      if (rule.weekday === weekday && ruleAppliesOn(rule, date)) {
        open.push(windowOnDate(date, rule.startMinute, rule.endMinute, timeZone));
      }
    }
  }

  for (const exception of exceptions) {
    if (exception.date < firstDate || exception.date > lastDate) continue;
    const window = windowOnDate(
      exception.date,
      exception.startMinute ?? 0,
      exception.endMinute ?? MINUTES_PER_DAY,
      timeZone,
    );
    (exception.kind === "extra" ? open : closed).push(window);
  }

  return subtractIntervals(open, closed);
}

/** The first and last calendar dates a client may book, given the lead time and horizon. */
export function bookingWindow(
  now: Date,
  settings: Pick<SlotSettings, "maxAdvanceDays">,
  timeZone: string,
): { firstDate: IsoDate; lastDate: IsoDate } {
  const firstDate = isoDateInZone(now, timeZone);
  return { firstDate, lastDate: addDays(firstDate, settings.maxAdvanceDays) };
}

/**
 * Start instants of every lesson that can be booked.
 * Starts sit on a `stepMinutes` grid. Because Europe/Vilnius offsets are whole hours, a grid on
 * the epoch is also a grid on the wall clock, on both sides of a DST change.
 */
export function computeBookableSlots(
  input: AvailabilityInput,
  settings: SlotSettings,
  now: Date,
): Date[] {
  const { firstDate, lastDate } = bookingWindow(now, settings, input.timeZone);
  const earliestStart = addMinutes(now, settings.minLeadHours * 60);
  const stepMs = settings.stepMinutes * MINUTE_MS;
  const durationMs = settings.durationMinutes * MINUTE_MS;
  const slots: Date[] = [];

  for (const interval of computeFreeIntervals(input, firstDate, lastDate)) {
    const from = Math.max(interval.start.getTime(), earliestStart.getTime());
    const firstStart = Math.ceil(from / stepMs) * stepMs;
    for (let start = firstStart; start + durationMs <= interval.end.getTime(); start += stepMs) {
      slots.push(new Date(start));
    }
  }
  return slots;
}

/** Whether one specific start is currently bookable. Used to re-check a slot on the server. */
export function isSlotBookable(
  input: AvailabilityInput,
  settings: SlotSettings,
  now: Date,
  start: Date,
): boolean {
  const target = start.getTime();
  return computeBookableSlots(input, settings, now).some((slot) => slot.getTime() === target);
}

export type RuleValidationError = "invalid_range" | "overlap";

/**
 * Weekly rules must be well-formed and must not overlap on the same weekday in a week where both
 * apply: an even-week and an odd-week window may cover the same hours.
 */
export function validateWeeklyRules(rules: readonly WeeklyRule[]): RuleValidationError | null {
  for (const rule of rules) {
    const validWeekday = Number.isInteger(rule.weekday) && rule.weekday >= 1 && rule.weekday <= 7;
    const validWeeks = rule.weeks === undefined || RULE_WEEKS.includes(rule.weeks);
    const validRange =
      rule.startMinute >= 0 &&
      rule.endMinute <= MINUTES_PER_DAY &&
      rule.startMinute < rule.endMinute;
    if (!validWeekday || !validRange || !validWeeks) return "invalid_range";
  }
  for (let weekday = 1; weekday <= 7; weekday += 1) {
    const sameDay = rules.filter((rule) => rule.weekday === weekday);
    for (const [index, a] of sameDay.entries()) {
      for (const b of sameDay.slice(index + 1)) {
        const overlaps = a.startMinute < b.endMinute && b.startMinute < a.endMinute;
        if (overlaps && sharesWeeks(a.weeks, b.weeks)) return "overlap";
      }
    }
  }
  return null;
}

export { mergeIntervals };
