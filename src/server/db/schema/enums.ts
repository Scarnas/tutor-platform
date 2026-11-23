import { pgEnum } from "drizzle-orm/pg-core";

export const userRole = pgEnum("user_role", ["guardian", "student", "tutor", "admin"]);
export const userStatus = pgEnum("user_status", ["active", "suspended", "deleted"]);
export const authTokenKind = pgEnum("auth_token_kind", [
  "email_verification",
  "password_reset",
  "student_invite",
]);
export const consentKind = pgEnum("consent_kind", ["terms", "privacy", "guardian_for_minor"]);
export const tutorStatus = pgEnum("tutor_status", [
  "draft",
  "pending",
  "approved",
  "rejected",
  "suspended",
]);
export const subjectCategory = pgEnum("subject_category", ["school", "university"]);
export const exceptionKind = pgEnum("availability_exception_kind", ["unavailable", "extra"]);
export const lessonFormat = pgEnum("lesson_format", ["online", "in_person"]);
export const requestFormat = pgEnum("request_format", ["online", "in_person", "either"]);
export const requestGoal = pgEnum("request_goal", [
  "improve_grades",
  "catch_up",
  "exam_nmpp",
  "exam_pupp",
  "exam_vbe",
  "exam_mbe",
  "university",
  "other",
]);
export const requestStatus = pgEnum("request_status", ["new", "in_review", "matched", "closed"]);
export const lessonStatus = pgEnum("lesson_status", [
  "requested",
  "confirmed",
  "completed",
  "no_show",
  "cancelled_by_guardian",
  "cancelled_by_tutor",
  "cancelled_by_admin",
  "expired",
]);
export const paymentMethod = pgEnum("payment_method", ["card", "credit"]);
export const paymentProvider = pgEnum("payment_provider", ["stripe", "manual"]);
export const paymentStatus = pgEnum("payment_status", [
  "pending",
  "succeeded",
  "failed",
  "expired",
  "partially_refunded",
  "refunded",
]);
export const refundStatus = pgEnum("refund_status", ["pending", "succeeded", "failed"]);
export const packageStatus = pgEnum("package_status", ["pending", "active", "refunded"]);
export const creditReason = pgEnum("credit_reason", [
  "package_purchase",
  "lesson_booking",
  "lesson_refund",
  "package_refund",
  "admin_adjustment",
]);
export const reviewStatus = pgEnum("review_status", ["pending", "published", "rejected"]);
export const emailStatus = pgEnum("email_status", ["queued", "sent", "failed"]);
