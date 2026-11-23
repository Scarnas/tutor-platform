import { randomUUID } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import * as s from "@/server/db/schema";

/** Empties every table that holds test data. Subjects are reference data and stay. */
export async function resetDatabase(): Promise<void> {
  await db.execute(sql`
    TRUNCATE users, requests, lessons, lesson_notes, reviews, packages, package_credits, payments,
      refunds, webhook_events, audit_log, email_events, rate_limits, site_events, promo_codes, lesson_series, tutor_photos RESTART IDENTITY CASCADE
  `);
}

const unique = (prefix: string): string => `${prefix}-${randomUUID().slice(0, 8)}`;

async function subjectId(key: string): Promise<string> {
  const [subject] = await db
    .select({ id: s.subjects.id })
    .from(s.subjects)
    .where(eq(s.subjects.key, key));
  if (!subject) throw new Error(`Subject ${key} missing; run migrations`);
  return subject.id;
}

/** A family past its welcome offer unless `welcomeOffer` is set, so prices are list prices. */
export async function createGuardian(
  options: { creditCents?: number; level?: number; welcomeOffer?: boolean } = {},
) {
  const email = `${unique("guardian")}@test.invalid`;
  const [user] = await db
    .insert(s.users)
    .values({ email, role: "guardian", fullName: "Test Guardian", emailVerifiedAt: new Date() })
    .returning();
  const [guardian] = await db
    .insert(s.guardians)
    .values({ userId: user!.id, welcomeOfferEnabled: options.welcomeOffer ?? false })
    .returning();
  const [student] = await db
    .insert(s.studentProfiles)
    .values({
      guardianId: guardian!.id,
      firstName: "Mokinys",
      level: options.level ?? 9,
      birthYear: 2011,
    })
    .returning();
  if (options.creditCents) {
    await db.insert(s.packageCredits).values({
      guardianId: guardian!.id,
      deltaCents: options.creditCents,
      reason: "admin_adjustment",
    });
  }
  return { userId: user!.id, email, guardianId: guardian!.id, studentProfileId: student!.id };
}

/** An approved maths tutor for grades 5-12 at 24 EUR/h, free every day from 08:00 to 20:00. */
export async function createTutor(options: { status?: "approved" | "pending" } = {}) {
  const slug = unique("tutor");
  const [user] = await db
    .insert(s.users)
    .values({
      email: `${slug}@test.invalid`,
      role: "tutor",
      fullName: "Test Tutor",
      emailVerifiedAt: new Date(),
    })
    .returning();
  const [profile] = await db
    .insert(s.tutorProfiles)
    .values({
      userId: user!.id,
      slug,
      status: options.status ?? "approved",
      approvedAt: new Date(),
    })
    .returning();
  const mathematics = await subjectId("mathematics");
  await db.insert(s.tutorSubjects).values({
    tutorProfileId: profile!.id,
    subjectId: mathematics,
    minLevel: 5,
    maxLevel: 12,
    hourlyRateCents: 2400,
  });
  await db.insert(s.availabilityRules).values(
    [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({
      tutorProfileId: profile!.id,
      weekday,
      startMinute: 8 * 60,
      endMinute: 20 * 60,
    })),
  );
  return { userId: user!.id, tutorProfileId: profile!.id, slug, subjectId: mathematics };
}

export async function createAdmin() {
  const [user] = await db
    .insert(s.users)
    .values({
      email: `${unique("admin")}@test.invalid`,
      role: "admin",
      fullName: "Test Admin",
      emailVerifiedAt: new Date(),
    })
    .returning();
  return { userId: user!.id };
}

/** A fixed "now" and a slot three days later at 10:00 Vilnius time, inside the tutor's rules. */
export const NOW = new Date("2026-10-12T09:00:00Z");
export const SLOT = new Date("2026-10-15T07:00:00Z");

export function bookingInput(
  guardian: Awaited<ReturnType<typeof createGuardian>>,
  tutor: Awaited<ReturnType<typeof createTutor>>,
  overrides: Partial<{
    startsAt: Date;
    paymentMethod: "card" | "credit";
    durationMinutes: number;
  }> = {},
) {
  return {
    guardianId: guardian.guardianId,
    guardianEmail: guardian.email,
    studentProfileId: guardian.studentProfileId,
    tutorSlug: tutor.slug,
    subjectId: tutor.subjectId,
    startsAt: SLOT,
    durationMinutes: 60,
    format: "online" as const,
    paymentMethod: "credit" as const,
    locale: "lt",
    checkoutDescription: "Test lesson",
    ...overrides,
  };
}
