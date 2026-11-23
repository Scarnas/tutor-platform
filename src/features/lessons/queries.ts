import { and, asc, count, desc, eq, gte, inArray, not, type SQL } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";
import type { SubjectKey } from "@/content/subjects";
import type { LessonStatus } from "@/domain/lesson-status";
import { db } from "@/server/db/client";
import {
  guardians,
  lessonNotes,
  lessons,
  reviews,
  studentProfiles,
  subjects,
  tutorProfiles,
  users,
} from "@/server/db/schema";

const tutorUser = alias(users, "tutor_user");
const guardianUser = alias(users, "guardian_user");

export type LessonScope =
  | { guardianId: string }
  | { studentProfileId: string }
  | { tutorProfileId: string }
  | { all: true };

function scopeCondition(scope: LessonScope): SQL | undefined {
  if ("guardianId" in scope) return eq(lessons.guardianId, scope.guardianId);
  if ("studentProfileId" in scope) return eq(lessons.studentProfileId, scope.studentProfileId);
  if ("tutorProfileId" in scope) return eq(lessons.tutorProfileId, scope.tutorProfileId);
  return undefined;
}

const summaryColumns = {
  id: lessons.id,
  startsAt: lessons.startsAt,
  endsAt: lessons.endsAt,
  status: lessons.status,
  format: lessons.format,
  priceCents: lessons.priceCents,
  discountCents: lessons.discountCents,
  tutorPayoutCents: lessons.tutorPayoutCents,
  subjectKey: subjects.key,
  studentName: studentProfiles.firstName,
  studentLevel: studentProfiles.level,
  tutorName: tutorUser.fullName,
  tutorSlug: tutorProfiles.slug,
  guardianName: guardianUser.fullName,
};

export type LessonSummary = Omit<
  Awaited<ReturnType<typeof selectSummaries>>[number],
  "subjectKey"
> & {
  subjectKey: SubjectKey;
};

function selectSummaries(where: SQL | undefined, order: SQL, limit: number, offset = 0) {
  return db
    .select(summaryColumns)
    .from(lessons)
    .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
    .innerJoin(studentProfiles, eq(studentProfiles.id, lessons.studentProfileId))
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, lessons.tutorProfileId))
    .innerJoin(tutorUser, eq(tutorUser.id, tutorProfiles.userId))
    .innerJoin(guardians, eq(guardians.id, lessons.guardianId))
    .innerJoin(guardianUser, eq(guardianUser.id, guardians.userId))
    .where(where)
    .orderBy(order)
    .limit(limit)
    .offset(offset);
}

const typed = (rows: Awaited<ReturnType<typeof selectSummaries>>): LessonSummary[] =>
  rows.map((row) => ({ ...row, subjectKey: row.subjectKey as SubjectKey }));

const UPCOMING: LessonStatus[] = ["requested", "confirmed"];

/** Lessons that have not ended yet and are still going ahead, soonest first. */
export async function listUpcomingLessons(
  scope: LessonScope,
  now: Date,
  limit = 50,
): Promise<LessonSummary[]> {
  return typed(
    await selectSummaries(
      and(scopeCondition(scope), inArray(lessons.status, UPCOMING), gte(lessons.endsAt, now)),
      asc(lessons.startsAt),
      limit,
    ),
  );
}

/** Everything that is not upcoming: finished, cancelled, expired or awaiting closure. */
export async function listPastLessons(
  scope: LessonScope,
  now: Date,
  limit = 50,
): Promise<LessonSummary[]> {
  const stillAhead = and(inArray(lessons.status, UPCOMING), gte(lessons.endsAt, now));
  return typed(
    await selectSummaries(
      and(scopeCondition(scope), not(stillAhead!)),
      desc(lessons.startsAt),
      limit,
    ),
  );
}

export const ADMIN_LESSONS_PER_PAGE = 30;

export async function listAllLessons(
  filter: { status?: LessonStatus },
  page: number,
): Promise<{ lessons: LessonSummary[]; pageCount: number }> {
  const where = filter.status ? eq(lessons.status, filter.status) : undefined;
  const [rows, [totals]] = await Promise.all([
    selectSummaries(
      where,
      desc(lessons.startsAt),
      ADMIN_LESSONS_PER_PAGE,
      (page - 1) * ADMIN_LESSONS_PER_PAGE,
    ),
    db.select({ total: count() }).from(lessons).where(where),
  ]);
  return {
    lessons: typed(rows),
    pageCount: Math.max(1, Math.ceil((totals?.total ?? 0) / ADMIN_LESSONS_PER_PAGE)),
  };
}

export type LessonNote = {
  id: string;
  body: string;
  homework: string | null;
  sharedWithFamily: boolean;
  updatedAt: Date;
};

export async function listLessonNotes(lessonId: string): Promise<LessonNote[]> {
  return db
    .select({
      id: lessonNotes.id,
      body: lessonNotes.body,
      homework: lessonNotes.homework,
      sharedWithFamily: lessonNotes.sharedWithFamily,
      updatedAt: lessonNotes.updatedAt,
    })
    .from(lessonNotes)
    .where(eq(lessonNotes.lessonId, lessonId))
    .orderBy(asc(lessonNotes.createdAt));
}

export async function getLessonReview(lessonId: string) {
  const [review] = await db
    .select({ rating: reviews.rating, body: reviews.body, status: reviews.status })
    .from(reviews)
    .where(eq(reviews.lessonId, lessonId))
    .limit(1);
  return review ?? null;
}
