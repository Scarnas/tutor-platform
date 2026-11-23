import { and, count, desc, eq, gte, ilike, inArray, ne, or, sql } from "drizzle-orm";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db/client";
import { bucketDate, localBucket } from "@/server/db/time-buckets";
import {
  guardians,
  lessons,
  payments,
  reviews,
  sessions,
  tutorPhotos,
  tutorProfiles,
  users,
} from "@/server/db/schema";

const DELIVERED = ["completed", "no_show"] as const;
const WEEKS = 12;
const MONTHS = 12;

export type WeeklyLessons = { week: Date; booked: number; delivered: number };

/** Lessons per week (weeks start on Monday, Vilnius time) for the last twelve weeks. */
export async function lessonsPerWeek(now: Date): Promise<WeeklyLessons[]> {
  const week = localBucket("week", lessons.startsAt);
  const since = new Date(now.getTime() - WEEKS * 7 * 86_400_000);
  const rows = await db
    .select({
      week,
      booked: sql<number>`count(*) FILTER (WHERE ${lessons.status} IN ('confirmed', 'completed', 'no_show'))::int`,
      delivered: sql<number>`count(*) FILTER (WHERE ${lessons.status} IN ('completed', 'no_show'))::int`,
    })
    .from(lessons)
    .where(gte(lessons.startsAt, since))
    .groupBy(week)
    .orderBy(desc(week));
  return rows.map((row) => ({ ...row, week: bucketDate(row.week) }));
}

export type MonthlyRevenue = {
  month: Date;
  grossCents: number;
  refundedCents: number;
  payments: number;
};

/** Card and manual payments received per month, with refunds shown separately. */
export async function revenuePerMonth(): Promise<MonthlyRevenue[]> {
  const month = localBucket("month", payments.paidAt);
  const rows = await db
    .select({
      month,
      grossCents: sql<number>`sum(${payments.amountCents})::int`,
      refundedCents: sql<number>`sum(${payments.refundedCents})::int`,
      payments: sql<number>`count(*)::int`,
    })
    .from(payments)
    .where(inArray(payments.status, ["succeeded", "partially_refunded", "refunded"]))
    .groupBy(month)
    .orderBy(desc(month))
    .limit(MONTHS);
  return rows.map((row) => ({ ...row, month: bucketDate(row.month) }));
}

/** Tutors who are public, and how many of them taught in the last 30 days. */
export async function tutorActivity(
  now: Date,
): Promise<{ approved: number; taughtRecently: number }> {
  const since = new Date(now.getTime() - 30 * 86_400_000);
  const [[approved], [recent]] = await Promise.all([
    db.select({ total: count() }).from(tutorProfiles).where(eq(tutorProfiles.status, "approved")),
    db
      .select({ total: sql<number>`count(DISTINCT ${lessons.tutorProfileId})::int` })
      .from(lessons)
      .where(and(inArray(lessons.status, [...DELIVERED]), gte(lessons.startsAt, since))),
  ]);
  return { approved: approved?.total ?? 0, taughtRecently: recent?.total ?? 0 };
}

/** The numbers on the admin home page: what is waiting for someone to act. */
export async function queueCounts(): Promise<{
  applications: number;
  reviews: number;
  photos: number;
}> {
  const [[applications], [pendingReviews], [pendingPhotos]] = await Promise.all([
    db.select({ total: count() }).from(tutorProfiles).where(eq(tutorProfiles.status, "pending")),
    db.select({ total: count() }).from(reviews).where(eq(reviews.status, "pending")),
    db.select({ total: count() }).from(tutorPhotos).where(eq(tutorPhotos.status, "pending")),
  ]);
  return {
    applications: applications?.total ?? 0,
    reviews: pendingReviews?.total ?? 0,
    photos: pendingPhotos?.total ?? 0,
  };
}

export async function listUsers(search: string | undefined) {
  const term = search?.trim();
  return db
    .select({
      id: users.id,
      fullName: users.fullName,
      email: users.email,
      role: users.role,
      status: users.status,
      createdAt: users.createdAt,
      guardianId: guardians.id,
    })
    .from(users)
    .leftJoin(guardians, eq(guardians.userId, users.id))
    .where(
      and(
        ne(users.status, "deleted"),
        term ? or(ilike(users.fullName, `%${term}%`), ilike(users.email, `%${term}%`)) : undefined,
      ),
    )
    .orderBy(desc(users.createdAt))
    .limit(100);
}

/** Suspending a user signs them out everywhere at once. Admins cannot be suspended here. */
export async function setUserSuspended(input: {
  userId: string;
  suspended: boolean;
  adminUserId: string;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(users)
      .set({ status: input.suspended ? "suspended" : "active" })
      .where(
        and(
          eq(users.id, input.userId),
          ne(users.role, "admin"),
          eq(users.status, input.suspended ? "active" : "suspended"),
        ),
      )
      .returning({ id: users.id });
    if (updated.length === 0) return false;
    if (input.suspended) await tx.delete(sessions).where(eq(sessions.userId, input.userId));
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: input.suspended ? "user.suspended" : "user.reinstated",
      entityType: "user",
      entityId: input.userId,
    });
    return true;
  });
}
