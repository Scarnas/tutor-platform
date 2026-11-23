import { describe, expect, it } from "vitest";
import {
  addDays,
  eachIsoDate,
  isoDateInZone,
  isoWeekday,
  mergeIntervals,
  subtractIntervals,
  weeklyOccurrences,
  zonedTimeToInstant,
} from "@/domain/time";

const VILNIUS = "Europe/Vilnius";
const at = (iso: string) => new Date(iso);
const span = (start: string, end: string) => ({ start: at(start), end: at(end) });

describe("zonedTimeToInstant", () => {
  it("uses UTC+2 in winter and UTC+3 in summer", () => {
    expect(zonedTimeToInstant("2026-01-15", 10 * 60, VILNIUS)).toEqual(at("2026-01-15T08:00:00Z"));
    expect(zonedTimeToInstant("2026-07-15", 10 * 60, VILNIUS)).toEqual(at("2026-07-15T07:00:00Z"));
  });

  it("treats minute 1440 as the following midnight", () => {
    expect(zonedTimeToInstant("2026-01-15", 1440, VILNIUS)).toEqual(at("2026-01-15T22:00:00Z"));
  });

  it("moves a time skipped by the spring change to just after the gap", () => {
    // On 2026-03-29 the clock jumps from 03:00 to 04:00, so 03:30 does not exist.
    expect(zonedTimeToInstant("2026-03-29", 3 * 60 + 30, VILNIUS)).toEqual(
      at("2026-03-29T01:30:00Z"),
    );
  });

  it("resolves a time repeated in autumn to its first occurrence", () => {
    // On 2026-10-25 the hour 03:00-04:00 happens twice; the first is still UTC+3.
    expect(zonedTimeToInstant("2026-10-25", 3 * 60 + 30, VILNIUS)).toEqual(
      at("2026-10-25T00:30:00Z"),
    );
  });
});

describe("calendar helpers", () => {
  it("finds the Vilnius date of an instant near midnight", () => {
    expect(isoDateInZone(at("2026-06-30T21:30:00Z"), VILNIUS)).toBe("2026-07-01");
    expect(isoDateInZone(at("2026-12-31T21:30:00Z"), VILNIUS)).toBe("2026-12-31");
  });

  it("returns ISO weekdays with Monday as 1 and Sunday as 7", () => {
    expect(isoWeekday("2026-10-12")).toBe(1);
    expect(isoWeekday("2026-10-18")).toBe(7);
  });

  it("adds days across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    expect(eachIsoDate("2026-02-27", "2026-03-01")).toEqual([
      "2026-02-27",
      "2026-02-28",
      "2026-03-01",
    ]);
  });
});

describe("interval arithmetic", () => {
  it("merges touching and overlapping intervals and drops empty ones", () => {
    const merged = mergeIntervals([
      span("2026-01-01T10:00:00Z", "2026-01-01T11:00:00Z"),
      span("2026-01-01T08:00:00Z", "2026-01-01T09:00:00Z"),
      span("2026-01-01T09:00:00Z", "2026-01-01T09:30:00Z"),
      span("2026-01-01T10:30:00Z", "2026-01-01T12:00:00Z"),
      span("2026-01-01T13:00:00Z", "2026-01-01T13:00:00Z"),
    ]);
    expect(merged).toEqual([
      span("2026-01-01T08:00:00Z", "2026-01-01T09:30:00Z"),
      span("2026-01-01T10:00:00Z", "2026-01-01T12:00:00Z"),
    ]);
  });

  it("cuts blocked time out of the middle, the edges and the whole", () => {
    const source = [span("2026-01-01T08:00:00Z", "2026-01-01T12:00:00Z")];
    expect(
      subtractIntervals(source, [span("2026-01-01T09:00:00Z", "2026-01-01T10:00:00Z")]),
    ).toEqual([
      span("2026-01-01T08:00:00Z", "2026-01-01T09:00:00Z"),
      span("2026-01-01T10:00:00Z", "2026-01-01T12:00:00Z"),
    ]);
    expect(
      subtractIntervals(source, [span("2026-01-01T07:00:00Z", "2026-01-01T09:00:00Z")]),
    ).toEqual([span("2026-01-01T09:00:00Z", "2026-01-01T12:00:00Z")]);
    expect(
      subtractIntervals(source, [span("2026-01-01T07:00:00Z", "2026-01-01T13:00:00Z")]),
    ).toEqual([]);
  });
});

describe("weeklyOccurrences", () => {
  it("keeps the wall-clock time when the clocks go back", () => {
    const first = new Date("2026-10-15T14:00:00Z"); // 17:00 in Vilnius, UTC+3
    expect(weeklyOccurrences(first, 3, "Europe/Vilnius").map((date) => date.toISOString())).toEqual(
      ["2026-10-15T14:00:00.000Z", "2026-10-22T14:00:00.000Z", "2026-10-29T15:00:00.000Z"],
    );
  });

  it("keeps the wall-clock time when the clocks go forward", () => {
    const first = new Date("2026-03-23T15:00:00Z"); // 17:00 in Vilnius, UTC+2
    expect(weeklyOccurrences(first, 2, "Europe/Vilnius").map((date) => date.toISOString())).toEqual(
      ["2026-03-23T15:00:00.000Z", "2026-03-30T14:00:00.000Z"],
    );
  });

  it("returns just the lesson itself for a single week", () => {
    const first = new Date("2026-10-15T14:00:00Z");
    expect(weeklyOccurrences(first, 1, "Europe/Vilnius")).toEqual([first]);
  });
});
