import { err, ok, type Result } from "./result";

export const LESSON_STATUSES = [
  "requested",
  "confirmed",
  "completed",
  "no_show",
  "cancelled_by_guardian",
  "cancelled_by_tutor",
  "cancelled_by_admin",
  "expired",
] as const;
export type LessonStatus = (typeof LESSON_STATUSES)[number];

/** Statuses in which the lesson occupies the tutor's and the student's time. */
export const SLOT_HOLDING_STATUSES = [
  "requested",
  "confirmed",
  "completed",
  "no_show",
] as const satisfies readonly LessonStatus[];

export type LessonEvent =
  | "confirm_payment"
  | "expire_hold"
  | "complete"
  | "mark_no_show"
  | "cancel_by_guardian"
  | "cancel_by_tutor"
  | "cancel_by_admin";

const TRANSITIONS: Record<LessonStatus, Partial<Record<LessonEvent, LessonStatus>>> = {
  requested: {
    confirm_payment: "confirmed",
    expire_hold: "expired",
    cancel_by_guardian: "cancelled_by_guardian",
    cancel_by_admin: "cancelled_by_admin",
  },
  confirmed: {
    complete: "completed",
    mark_no_show: "no_show",
    cancel_by_guardian: "cancelled_by_guardian",
    cancel_by_tutor: "cancelled_by_tutor",
    cancel_by_admin: "cancelled_by_admin",
  },
  completed: {},
  no_show: {},
  cancelled_by_guardian: {},
  cancelled_by_tutor: {},
  cancelled_by_admin: {},
  expired: {},
};

export type TransitionError = {
  code: "invalid_transition";
  from: LessonStatus;
  event: LessonEvent;
};

export function nextLessonStatus(
  from: LessonStatus,
  event: LessonEvent,
): Result<LessonStatus, TransitionError> {
  const to = TRANSITIONS[from][event];
  return to ? ok(to) : err({ code: "invalid_transition", from, event });
}

export function isCancelled(status: LessonStatus): boolean {
  return status.startsWith("cancelled_by_") || status === "expired";
}

/** A lesson can be marked completed or no-show only once it has ended. */
export function canCloseLesson(status: LessonStatus, endsAt: Date, now: Date): boolean {
  return status === "confirmed" && now >= endsAt;
}

/** A review may be written only for a lesson that actually took place. */
export function canReviewLesson(status: LessonStatus): boolean {
  return status === "completed";
}
