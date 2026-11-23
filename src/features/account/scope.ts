import type { LessonScope } from "@/features/lessons/queries";
import type { SessionUser } from "@/server/auth/session";

/** Which lessons a family account sees: a guardian's whole family, or a student's own. */
export function familyLessonScope(user: SessionUser): LessonScope | null {
  if (user.guardianId) return { guardianId: user.guardianId };
  if (user.studentProfileId) return { studentProfileId: user.studentProfileId };
  return null;
}
