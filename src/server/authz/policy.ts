/**
 * The one place that decides who may do what. Server actions, route handlers and pages all go
 * through `can` (via src/server/authz/guard.ts); the UI only hides what this already forbids.
 */
export type Role = "guardian" | "student" | "tutor" | "admin";
export type TutorStatus = "draft" | "pending" | "approved" | "rejected" | "suspended";

export type Actor = {
  userId: string;
  role: Role;
  emailVerified: boolean;
  /** Set for guardians. */
  guardianId: string | null;
  /** Set for students with their own login. */
  studentProfileId: string | null;
  /** Set for tutors. */
  tutorProfileId: string | null;
  tutorStatus: TutorStatus | null;
};

type LessonParties = { guardianId: string; tutorProfileId: string; studentProfileId: string };

export type Permission =
  | { action: "area.guardian" | "area.student" | "area.tutor" | "area.admin" }
  | { action: "student_profile.manage"; guardianId: string }
  | { action: "lesson.book"; guardianId: string }
  | { action: "lesson.view"; lesson: LessonParties }
  | { action: "lesson.cancel"; lesson: LessonParties }
  | { action: "lesson.reschedule"; lesson: LessonParties }
  | { action: "lesson.close"; lesson: LessonParties }
  | { action: "lesson_note.write"; lesson: LessonParties }
  | { action: "lesson_note.read"; lesson: LessonParties; sharedWithFamily: boolean }
  | { action: "availability.manage"; tutorProfileId: string }
  | { action: "tutor_profile.edit"; tutorProfileId: string }
  | { action: "tutor_earnings.view"; tutorProfileId: string }
  | { action: "billing.view"; guardianId: string }
  | { action: "billing.pay"; guardianId: string }
  | { action: "review.create"; lesson: LessonParties }
  | { action: "account.export" | "account.delete"; userId: string }
  | { action: AdminAction };

/** Things only the agency's staff may do. */
export type AdminAction =
  | "tutor.moderate"
  | "request.manage"
  | "review.moderate"
  | "payment.refund"
  | "credit.adjust"
  | "user.manage"
  | "lesson.manage"
  | "promo.manage"
  | "report.view";

const isAdmin = (actor: Actor): boolean => actor.role === "admin";

const ownsAsGuardian = (actor: Actor, guardianId: string): boolean =>
  actor.role === "guardian" && actor.guardianId === guardianId;

const teaches = (actor: Actor, tutorProfileId: string): boolean =>
  actor.role === "tutor" && actor.tutorProfileId === tutorProfileId;

const teachesApproved = (actor: Actor, tutorProfileId: string): boolean =>
  teaches(actor, tutorProfileId) && actor.tutorStatus === "approved";

const attends = (actor: Actor, studentProfileId: string): boolean =>
  actor.role === "student" && actor.studentProfileId === studentProfileId;

export function can(actor: Actor | null, permission: Permission): boolean {
  if (!actor) return false;

  switch (permission.action) {
    case "area.guardian":
      return actor.role === "guardian";
    case "area.student":
      return actor.role === "student";
    case "area.tutor":
      return actor.role === "tutor";
    case "area.admin":
      return isAdmin(actor);

    case "student_profile.manage":
      return ownsAsGuardian(actor, permission.guardianId) || isAdmin(actor);

    case "lesson.book":
    case "billing.pay":
      return ownsAsGuardian(actor, permission.guardianId) && actor.emailVerified;

    case "lesson.view":
      return (
        ownsAsGuardian(actor, permission.lesson.guardianId) ||
        teaches(actor, permission.lesson.tutorProfileId) ||
        attends(actor, permission.lesson.studentProfileId) ||
        isAdmin(actor)
      );

    case "lesson.cancel":
      return (
        ownsAsGuardian(actor, permission.lesson.guardianId) ||
        teachesApproved(actor, permission.lesson.tutorProfileId) ||
        isAdmin(actor)
      );

    case "lesson.reschedule":
      return ownsAsGuardian(actor, permission.lesson.guardianId) || isAdmin(actor);

    case "lesson.close":
      return teachesApproved(actor, permission.lesson.tutorProfileId) || isAdmin(actor);

    case "lesson_note.write":
      return teachesApproved(actor, permission.lesson.tutorProfileId);

    case "lesson_note.read":
      if (teaches(actor, permission.lesson.tutorProfileId) || isAdmin(actor)) return true;
      return (
        permission.sharedWithFamily &&
        (ownsAsGuardian(actor, permission.lesson.guardianId) ||
          attends(actor, permission.lesson.studentProfileId))
      );

    case "availability.manage":
    case "tutor_earnings.view":
      return teaches(actor, permission.tutorProfileId);

    case "tutor_profile.edit":
      return teaches(actor, permission.tutorProfileId) || isAdmin(actor);

    case "billing.view":
      return ownsAsGuardian(actor, permission.guardianId) || isAdmin(actor);

    case "review.create":
      return (
        ownsAsGuardian(actor, permission.lesson.guardianId) ||
        attends(actor, permission.lesson.studentProfileId)
      );

    case "account.export":
    case "account.delete":
      return actor.userId === permission.userId;

    case "tutor.moderate":
    case "request.manage":
    case "review.moderate":
    case "payment.refund":
    case "credit.adjust":
    case "user.manage":
    case "lesson.manage":
    case "promo.manage":
    case "report.view":
      return isAdmin(actor);
  }
}

/** Where each role lands after signing in. Values are internal route ids. */
export const HOME_ROUTE = {
  guardian: "/account",
  student: "/account",
  tutor: "/teach",
  admin: "/admin",
} as const satisfies Record<Role, string>;
