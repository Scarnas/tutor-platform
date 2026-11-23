import { describe, expect, it } from "vitest";
import {
  LESSON_STATUSES,
  canCloseLesson,
  canReviewLesson,
  isCancelled,
  nextLessonStatus,
  type LessonEvent,
} from "@/domain/lesson-status";

const EVENTS: LessonEvent[] = [
  "confirm_payment",
  "expire_hold",
  "complete",
  "mark_no_show",
  "cancel_by_guardian",
  "cancel_by_tutor",
  "cancel_by_admin",
];

describe("lesson status machine", () => {
  it("confirms a requested lesson when it is paid", () => {
    expect(nextLessonStatus("requested", "confirm_payment")).toEqual({
      ok: true,
      value: "confirmed",
    });
  });

  it("expires an unpaid hold but never a confirmed lesson", () => {
    expect(nextLessonStatus("requested", "expire_hold")).toEqual({ ok: true, value: "expired" });
    expect(nextLessonStatus("confirmed", "expire_hold").ok).toBe(false);
  });

  it("only completes a confirmed lesson", () => {
    expect(nextLessonStatus("confirmed", "complete")).toEqual({ ok: true, value: "completed" });
    expect(nextLessonStatus("requested", "complete")).toEqual({
      ok: false,
      error: { code: "invalid_transition", from: "requested", event: "complete" },
    });
  });

  it("treats every terminal status as final", () => {
    const terminal = LESSON_STATUSES.filter(
      (status) => status !== "requested" && status !== "confirmed",
    );
    for (const status of terminal) {
      for (const event of EVENTS) {
        expect(nextLessonStatus(status, event).ok).toBe(false);
      }
    }
  });

  it("classifies cancelled and expired lessons as released", () => {
    expect(isCancelled("cancelled_by_tutor")).toBe(true);
    expect(isCancelled("expired")).toBe(true);
    expect(isCancelled("no_show")).toBe(false);
  });

  it("lets a lesson be closed only after it has ended", () => {
    const endsAt = new Date("2026-10-20T15:00:00Z");
    expect(canCloseLesson("confirmed", endsAt, new Date("2026-10-20T14:59:00Z"))).toBe(false);
    expect(canCloseLesson("confirmed", endsAt, new Date("2026-10-20T15:00:00Z"))).toBe(true);
    expect(canCloseLesson("requested", endsAt, new Date("2026-10-21T15:00:00Z"))).toBe(false);
  });

  it("allows reviews only for completed lessons", () => {
    expect(canReviewLesson("completed")).toBe(true);
    expect(canReviewLesson("no_show")).toBe(false);
    expect(canReviewLesson("confirmed")).toBe(false);
  });
});
