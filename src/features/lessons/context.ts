import { eq } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { SubjectKey } from "@/content/subjects";
import type { Executor } from "@/server/db/client";
import {
  guardians,
  lessons,
  studentProfiles,
  subjects,
  tutorProfiles,
  users,
} from "@/server/db/schema";
import type { EmailProps } from "@/server/email/templates";

const guardianUser = alias(users, "guardian_user");
const tutorUser = alias(users, "tutor_user");

export type LessonContext = NonNullable<Awaited<ReturnType<typeof loadLessonContext>>>;

/** A lesson with both parties' names and addresses: what notifications are built from. */
export async function loadLessonContext(executor: Executor, lessonId: string) {
  const [row] = await executor
    .select({
      lesson: lessons,
      subjectKey: subjects.key,
      studentName: studentProfiles.firstName,
      guardianUserId: guardianUser.id,
      guardianName: guardianUser.fullName,
      guardianEmail: guardianUser.email,
      tutorUserId: tutorUser.id,
      tutorName: tutorUser.fullName,
      tutorEmail: tutorUser.email,
      tutorSlug: tutorProfiles.slug,
      meetingUrl: tutorProfiles.meetingUrl,
      tutorCity: tutorProfiles.city,
    })
    .from(lessons)
    .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
    .innerJoin(studentProfiles, eq(studentProfiles.id, lessons.studentProfileId))
    .innerJoin(guardians, eq(guardians.id, lessons.guardianId))
    .innerJoin(guardianUser, eq(guardianUser.id, guardians.userId))
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, lessons.tutorProfileId))
    .innerJoin(tutorUser, eq(tutorUser.id, tutorProfiles.userId))
    .where(eq(lessons.id, lessonId))
    .limit(1);
  return row ? { ...row, subjectKey: row.subjectKey as SubjectKey } : null;
}

/** The lesson fields every lesson email shares. */
export function lessonEmailProps(
  context: LessonContext,
): Pick<
  EmailProps<"booking_confirmed">,
  "lessonId" | "subjectKey" | "tutorName" | "studentName" | "startsAt" | "endsAt" | "format"
> {
  return {
    lessonId: context.lesson.id,
    subjectKey: context.subjectKey,
    tutorName: context.tutorName,
    studentName: context.studentName,
    startsAt: context.lesson.startsAt.toISOString(),
    endsAt: context.lesson.endsAt.toISOString(),
    format: context.lesson.format,
  };
}

/** Each party of a lesson with the address and page their emails should point to. */
export function lessonRecipients(context: LessonContext) {
  return [
    {
      to: "guardian" as const,
      userId: context.guardianUserId,
      email: context.guardianEmail,
      name: context.guardianName,
      route: "/account/lessons/[id]" as const,
    },
    {
      to: "tutor" as const,
      userId: context.tutorUserId,
      email: context.tutorEmail,
      name: context.tutorName,
      route: "/teach/lessons/[id]" as const,
    },
  ];
}
