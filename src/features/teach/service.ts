import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { policy } from "@/config/policy";
import type { SubjectKey } from "@/content/subjects";
import { validateWeeklyRules, type WeeklyRule } from "@/domain/availability";
import { offerScope, type ExamTrack } from "@/domain/levels";
import { err, ok, type Result } from "@/domain/result";
import { isoDateInZone } from "@/domain/time";
import { db } from "@/server/db/client";
import { bucketDate, localBucket } from "@/server/db/time-buckets";
import {
  availabilityExceptions,
  availabilityRules,
  lessons,
  subjects,
  tutorProfiles,
  tutorSubjects,
} from "@/server/db/schema";

export async function getTutorProfile(tutorProfileId: string) {
  const [profile] = await db
    .select()
    .from(tutorProfiles)
    .where(eq(tutorProfiles.id, tutorProfileId))
    .limit(1);
  return profile ?? null;
}

export async function listTutorOffers(tutorProfileId: string) {
  const rows = await db
    .select({
      subjectId: subjects.id,
      subjectKey: subjects.key,
      minLevel: tutorSubjects.minLevel,
      maxLevel: tutorSubjects.maxLevel,
      hourlyRateCents: tutorSubjects.hourlyRateCents,
      examTracks: tutorSubjects.examTracks,
    })
    .from(tutorSubjects)
    .innerJoin(subjects, eq(subjects.id, tutorSubjects.subjectId))
    .where(eq(tutorSubjects.tutorProfileId, tutorProfileId))
    .orderBy(asc(subjects.sortOrder));
  return rows.map((row) => ({
    ...row,
    subjectKey: row.subjectKey as SubjectKey,
    examTracks: row.examTracks as ExamTrack[],
  }));
}

export async function listRules(tutorProfileId: string): Promise<WeeklyRule[]> {
  return db
    .select({
      weekday: availabilityRules.weekday,
      startMinute: availabilityRules.startMinute,
      endMinute: availabilityRules.endMinute,
      weeks: availabilityRules.weeks,
    })
    .from(availabilityRules)
    .where(eq(availabilityRules.tutorProfileId, tutorProfileId))
    .orderBy(asc(availabilityRules.weekday), asc(availabilityRules.startMinute));
}

/** Replaces the whole weekly schedule. Lessons already booked are not affected. */
export async function replaceRules(
  tutorProfileId: string,
  rules: WeeklyRule[],
): Promise<Result<null, "invalid_range" | "overlap">> {
  const problem = validateWeeklyRules(rules);
  if (problem) return err(problem);
  await db.transaction(async (tx) => {
    await tx.delete(availabilityRules).where(eq(availabilityRules.tutorProfileId, tutorProfileId));
    if (rules.length > 0) {
      await tx.insert(availabilityRules).values(rules.map((rule) => ({ ...rule, tutorProfileId })));
    }
  });
  return ok(null);
}

export async function listUpcomingExceptions(tutorProfileId: string, now: Date) {
  return db
    .select()
    .from(availabilityExceptions)
    .where(
      and(
        eq(availabilityExceptions.tutorProfileId, tutorProfileId),
        gte(availabilityExceptions.date, isoDateInZone(now, policy.timeZone)),
      ),
    )
    .orderBy(asc(availabilityExceptions.date), asc(availabilityExceptions.startMinute));
}

export async function addException(input: {
  tutorProfileId: string;
  date: string;
  kind: "unavailable" | "extra";
  startMinute: number | null;
  endMinute: number | null;
}): Promise<void> {
  await db.insert(availabilityExceptions).values(input);
}

export async function removeException(tutorProfileId: string, exceptionId: string): Promise<void> {
  await db
    .delete(availabilityExceptions)
    .where(
      and(
        eq(availabilityExceptions.id, exceptionId),
        eq(availabilityExceptions.tutorProfileId, tutorProfileId),
      ),
    );
}

export type ProfileInput = {
  headline: string;
  bio: string;
  education: string;
  languages: string[];
  offersOnline: boolean;
  offersInPerson: boolean;
  city: string | null;
  meetingUrl: string | null;
};

export async function updateTutorProfile(
  tutorProfileId: string,
  input: ProfileInput,
): Promise<void> {
  await db
    .update(tutorProfiles)
    .set({ ...input, city: input.offersInPerson ? input.city : null })
    .where(eq(tutorProfiles.id, tutorProfileId));
}

export type OfferInput = {
  subjectId: string;
  minLevel: number;
  maxLevel: number;
  hourlyRateCents: number;
  examTracks: ExamTrack[];
};

/**
 * Replaces the subjects a tutor teaches. At least one must remain. University subjects are
 * stored at university level whatever classes the form sent.
 */
export async function replaceOffers(tutorProfileId: string, offers: OfferInput[]): Promise<void> {
  await db.transaction(async (tx) => {
    const university = new Set(
      (
        await tx
          .select({ id: subjects.id })
          .from(subjects)
          .where(eq(subjects.category, "university"))
      ).map((subject) => subject.id),
    );
    await tx.delete(tutorSubjects).where(eq(tutorSubjects.tutorProfileId, tutorProfileId));
    await tx.insert(tutorSubjects).values(
      offers.map((offer) => ({
        ...offerScope(offer, university.has(offer.subjectId)),
        tutorProfileId,
      })),
    );
  });
}

/** A rejected or draft application goes back into the review queue. */
export async function resubmitApplication(tutorProfileId: string): Promise<boolean> {
  const updated = await db
    .update(tutorProfiles)
    .set({ status: "pending", submittedAt: new Date(), rejectionReason: null })
    .where(
      and(
        eq(tutorProfiles.id, tutorProfileId),
        inArray(tutorProfiles.status, ["draft", "rejected"]),
      ),
    )
    .returning({ id: tutorProfiles.id });
  return updated.length > 0;
}

export type MonthlyEarnings = { month: Date; lessonCount: number; payoutCents: number };

/** Earned payouts per calendar month (Vilnius time) for lessons that count as delivered. */
export async function listMonthlyEarnings(tutorProfileId: string): Promise<MonthlyEarnings[]> {
  const month = localBucket("month", lessons.startsAt);
  const rows = await db
    .select({
      month,
      lessonCount: sql<number>`count(*)::int`,
      payoutCents: sql<number>`sum(${lessons.tutorPayoutCents})::int`,
    })
    .from(lessons)
    .where(
      and(
        eq(lessons.tutorProfileId, tutorProfileId),
        inArray(lessons.status, ["completed", "no_show"]),
      ),
    )
    .groupBy(month)
    .orderBy(desc(month))
    .limit(24);
  return rows.map((row) => ({ ...row, month: bucketDate(row.month) }));
}
