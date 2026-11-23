import { describe, expect, it } from "vitest";
import { decideCancellation, freeChangeDeadline, isWithinFreeWindow } from "@/domain/cancellation";
import { lessonPriceCents, percentOf, tutorPayoutCents } from "@/domain/pricing";

const policy = { freeUntilHoursBefore: 24, lateFeePercent: 100 };
const startsAt = new Date("2026-10-20T14:00:00Z");

describe("pricing", () => {
  it("scales the hourly rate to the lesson length", () => {
    expect(lessonPriceCents(2400, 60)).toBe(2400);
    expect(lessonPriceCents(2400, 45)).toBe(1800);
    expect(lessonPriceCents(2400, 90)).toBe(3600);
  });

  it("rounds to the nearest cent", () => {
    expect(lessonPriceCents(2500, 45)).toBe(1875);
    expect(lessonPriceCents(1999, 45)).toBe(1499);
  });

  it("rejects non-positive or fractional input", () => {
    expect(() => lessonPriceCents(0, 60)).toThrow(RangeError);
    expect(() => lessonPriceCents(2400.5, 60)).toThrow(RangeError);
    expect(() => lessonPriceCents(2400, -60)).toThrow(RangeError);
  });

  it("rounds the tutor payout down so shares never exceed the price", () => {
    expect(tutorPayoutCents(2400, 25)).toBe(1800);
    expect(tutorPayoutCents(1875, 25)).toBe(1406);
    expect(tutorPayoutCents(2400, 0)).toBe(2400);
    expect(() => tutorPayoutCents(2400, 101)).toThrow(RangeError);
  });

  it("computes a percentage of an amount", () => {
    expect(percentOf(2400, 50)).toBe(1200);
    expect(percentOf(1875, 50)).toBe(938);
  });
});

describe("cancellation", () => {
  const cancel = (actor: "guardian" | "tutor" | "admin", now: string, lateFeePercent = 100) =>
    decideCancellation({
      actor,
      startsAt,
      now: new Date(now),
      priceCents: 2400,
      policy: { ...policy, lateFeePercent },
    });

  it("is free for the client until exactly 24 hours before", () => {
    expect(cancel("guardian", "2026-10-18T10:00:00Z")).toEqual({
      isFree: true,
      feeCents: 0,
      refundCents: 2400,
    });
    expect(cancel("guardian", "2026-10-19T14:00:00Z").isFree).toBe(true);
  });

  it("charges the client in full once inside 24 hours", () => {
    expect(cancel("guardian", "2026-10-19T14:00:01Z")).toEqual({
      isFree: false,
      feeCents: 2400,
      refundCents: 0,
    });
  });

  it("applies a partial late fee when the policy says so", () => {
    expect(cancel("guardian", "2026-10-20T09:00:00Z", 50)).toEqual({
      isFree: false,
      feeCents: 1200,
      refundCents: 1200,
    });
  });

  it("always refunds in full when the tutor or the agency cancels", () => {
    expect(cancel("tutor", "2026-10-20T13:00:00Z").refundCents).toBe(2400);
    expect(cancel("admin", "2026-10-20T13:59:00Z").refundCents).toBe(2400);
  });

  it("measures 24 hours in elapsed time across a DST change", () => {
    // Lesson at 10:00 Vilnius on 2026-10-25, the day clocks go back. 10:00 the day before is
    // 25 elapsed hours earlier; 11:00 the day before is exactly 24.
    const lesson = new Date("2026-10-25T08:00:00Z");
    expect(isWithinFreeWindow(lesson, new Date("2026-10-24T08:00:00Z"), policy)).toBe(true);
    expect(isWithinFreeWindow(lesson, new Date("2026-10-24T08:00:01Z"), policy)).toBe(false);
    expect(freeChangeDeadline(lesson, policy)).toEqual(new Date("2026-10-24T08:00:00Z"));
  });
});
