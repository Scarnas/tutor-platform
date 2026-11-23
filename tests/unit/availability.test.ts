import { describe, expect, it } from "vitest";
import {
  computeBookableSlots,
  computeFreeIntervals,
  isSlotBookable,
  validateWeeklyRules,
  type AvailabilityInput,
  type SlotSettings,
} from "@/domain/availability";
import { weekParity } from "@/domain/time";

const VILNIUS = "Europe/Vilnius";
const at = (iso: string) => new Date(iso);
const iso = (dates: Date[]) => dates.map((date) => date.toISOString());

const settings: SlotSettings = {
  durationMinutes: 60,
  stepMinutes: 30,
  minLeadHours: 12,
  maxAdvanceDays: 14,
};

const input = (overrides: Partial<AvailabilityInput> = {}): AvailabilityInput => ({
  rules: [],
  exceptions: [],
  busy: [],
  timeZone: VILNIUS,
  ...overrides,
});

describe("computeFreeIntervals", () => {
  it("opens a weekly rule on each matching weekday", () => {
    const free = computeFreeIntervals(
      input({ rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 18 * 60 }] }),
      "2026-10-12",
      "2026-10-19",
    );
    expect(free).toEqual([
      { start: at("2026-10-12T13:00:00Z"), end: at("2026-10-12T15:00:00Z") },
      { start: at("2026-10-19T13:00:00Z"), end: at("2026-10-19T15:00:00Z") },
    ]);
  });

  it("opens even-week and odd-week rules only in their weeks", () => {
    // 2026-10-19 starts ISO week 43 (odd), 2026-10-26 week 44 (even).
    const free = computeFreeIntervals(
      input({
        rules: [
          { weekday: 1, startMinute: 16 * 60, endMinute: 18 * 60, weeks: "odd" },
          { weekday: 1, startMinute: 10 * 60, endMinute: 12 * 60, weeks: "even" },
        ],
      }),
      "2026-10-19",
      "2026-11-02",
    );
    expect(iso(free.map((interval) => interval.start))).toEqual([
      "2026-10-19T13:00:00.000Z",
      "2026-10-26T08:00:00.000Z",
      "2026-11-02T14:00:00.000Z",
    ]);
  });

  it("keeps the same local hours on both sides of a DST change", () => {
    const free = computeFreeIntervals(
      input({ rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 18 * 60 }] }),
      "2026-03-23",
      "2026-03-30",
    );
    expect(free.map((interval) => interval.start.toISOString())).toEqual([
      "2026-03-23T14:00:00.000Z",
      "2026-03-30T13:00:00.000Z",
    ]);
  });

  it("blocks a whole day and a partial window with unavailable exceptions", () => {
    const rules = [
      { weekday: 1, startMinute: 9 * 60, endMinute: 12 * 60 },
      { weekday: 2, startMinute: 9 * 60, endMinute: 12 * 60 },
    ];
    const free = computeFreeIntervals(
      input({
        rules,
        exceptions: [
          { date: "2026-10-12", kind: "unavailable", startMinute: null, endMinute: null },
          { date: "2026-10-13", kind: "unavailable", startMinute: 10 * 60, endMinute: 11 * 60 },
        ],
      }),
      "2026-10-12",
      "2026-10-13",
    );
    expect(free).toEqual([
      { start: at("2026-10-13T06:00:00Z"), end: at("2026-10-13T07:00:00Z") },
      { start: at("2026-10-13T08:00:00Z"), end: at("2026-10-13T09:00:00Z") },
    ]);
  });

  it("adds time on a day with no rule through an extra exception", () => {
    const free = computeFreeIntervals(
      input({
        exceptions: [
          { date: "2026-10-17", kind: "extra", startMinute: 10 * 60, endMinute: 12 * 60 },
        ],
      }),
      "2026-10-12",
      "2026-10-18",
    );
    expect(free).toEqual([{ start: at("2026-10-17T07:00:00Z"), end: at("2026-10-17T09:00:00Z") }]);
  });

  it("removes time taken by existing lessons", () => {
    const free = computeFreeIntervals(
      input({
        rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 19 * 60 }],
        busy: [{ start: at("2026-10-12T14:00:00Z"), end: at("2026-10-12T15:00:00Z") }],
      }),
      "2026-10-12",
      "2026-10-12",
    );
    expect(free).toEqual([
      { start: at("2026-10-12T13:00:00Z"), end: at("2026-10-12T14:00:00Z") },
      { start: at("2026-10-12T15:00:00Z"), end: at("2026-10-12T16:00:00Z") },
    ]);
  });
});

describe("computeBookableSlots", () => {
  const now = at("2026-10-10T09:00:00Z");

  it("steps through a window and fits the full lesson inside it", () => {
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 18 * 60 }] }),
      { ...settings, maxAdvanceDays: 3 },
      now,
    );
    expect(iso(slots)).toEqual([
      "2026-10-12T13:00:00.000Z",
      "2026-10-12T13:30:00.000Z",
      "2026-10-12T14:00:00.000Z",
    ]);
  });

  it("offers no slot when the window is shorter than the lesson", () => {
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 17 * 60 }] }),
      { ...settings, durationMinutes: 90, maxAdvanceDays: 3 },
      now,
    );
    expect(slots).toEqual([]);
  });

  it("respects the minimum lead time", () => {
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 6, startMinute: 20 * 60, endMinute: 24 * 60 }] }),
      { ...settings, maxAdvanceDays: 1 },
      now,
    );
    // Saturday 2026-10-10: now is 12:00 local, so the earliest start is 00:00 on Sunday,
    // which leaves nothing inside the 20:00-24:00 window.
    expect(slots).toEqual([]);
  });

  it("does not look past the booking horizon", () => {
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 17 * 60 }] }),
      { ...settings, maxAdvanceDays: 8 },
      now,
    );
    expect(iso(slots)).toEqual(["2026-10-12T13:00:00.000Z"]);
  });

  it("skips the hour that does not exist when clocks go forward", () => {
    // 2026-03-29: 02:00-06:00 local is only three real hours.
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 7, startMinute: 2 * 60, endMinute: 6 * 60 }] }),
      { ...settings, maxAdvanceDays: 2 },
      at("2026-03-27T09:00:00Z"),
    );
    expect(iso(slots)).toEqual([
      "2026-03-29T00:00:00.000Z",
      "2026-03-29T00:30:00.000Z",
      "2026-03-29T01:00:00.000Z",
      "2026-03-29T01:30:00.000Z",
      "2026-03-29T02:00:00.000Z",
    ]);
  });

  it("covers the repeated hour when clocks go back", () => {
    // 2026-10-25: 02:00-06:00 local is five real hours.
    const slots = computeBookableSlots(
      input({ rules: [{ weekday: 7, startMinute: 2 * 60, endMinute: 6 * 60 }] }),
      { ...settings, maxAdvanceDays: 2 },
      at("2026-10-23T09:00:00Z"),
    );
    expect(slots).toHaveLength(9);
    expect(slots.at(0)?.toISOString()).toBe("2026-10-24T23:00:00.000Z");
    expect(slots.at(-1)?.toISOString()).toBe("2026-10-25T03:00:00.000Z");
  });

  it("re-checks a single slot", () => {
    const availability = input({
      rules: [{ weekday: 1, startMinute: 16 * 60, endMinute: 18 * 60 }],
    });
    expect(isSlotBookable(availability, settings, now, at("2026-10-12T13:30:00Z"))).toBe(true);
    expect(isSlotBookable(availability, settings, now, at("2026-10-12T13:15:00Z"))).toBe(false);
    expect(isSlotBookable(availability, settings, now, at("2026-10-12T14:30:00Z"))).toBe(false);
  });
});

describe("validateWeeklyRules", () => {
  it("accepts separate and touching windows", () => {
    expect(
      validateWeeklyRules([
        { weekday: 1, startMinute: 540, endMinute: 720 },
        { weekday: 1, startMinute: 720, endMinute: 900 },
        { weekday: 2, startMinute: 540, endMinute: 720 },
      ]),
    ).toBeNull();
  });

  it("rejects overlaps on the same weekday", () => {
    expect(
      validateWeeklyRules([
        { weekday: 3, startMinute: 540, endMinute: 720 },
        { weekday: 3, startMinute: 700, endMinute: 900 },
      ]),
    ).toBe("overlap");
  });

  it("lets even-week and odd-week windows share hours, but not with an every-week one", () => {
    expect(
      validateWeeklyRules([
        { weekday: 3, startMinute: 540, endMinute: 720, weeks: "even" },
        { weekday: 3, startMinute: 600, endMinute: 900, weeks: "odd" },
      ]),
    ).toBeNull();
    expect(
      validateWeeklyRules([
        { weekday: 3, startMinute: 540, endMinute: 720, weeks: "even" },
        { weekday: 3, startMinute: 600, endMinute: 900 },
      ]),
    ).toBe("overlap");
    expect(
      validateWeeklyRules([
        { weekday: 3, startMinute: 540, endMinute: 720, weeks: "odd" },
        { weekday: 3, startMinute: 600, endMinute: 900, weeks: "odd" },
      ]),
    ).toBe("overlap");
  });

  it("rejects malformed ranges", () => {
    expect(validateWeeklyRules([{ weekday: 8, startMinute: 0, endMinute: 60 }])).toBe(
      "invalid_range",
    );
    expect(validateWeeklyRules([{ weekday: 1, startMinute: 600, endMinute: 600 }])).toBe(
      "invalid_range",
    );
  });
});

describe("weekParity", () => {
  it("follows ISO week numbers in 2026 and keeps alternating into 2027", () => {
    expect(weekParity("2026-10-19")).toBe("odd"); // ISO week 43
    expect(weekParity("2026-10-25")).toBe("odd"); // Sunday of the same week
    expect(weekParity("2026-10-26")).toBe("even"); // ISO week 44
    expect(weekParity("2026-12-28")).toBe("odd"); // ISO week 53
    expect(weekParity("2027-01-04")).toBe("even"); // ISO week 1, still alternating
  });
});
