import "dotenv/config";
import { inArray, like } from "drizzle-orm";
import { env } from "../src/config/env";
import { policy } from "../src/config/policy";
import { hashPassword } from "../src/server/auth/password";
import { closeDatabase, db, type Transaction } from "../src/server/db/client";
import { syncSubjects } from "../src/server/db/reference-data";
import * as s from "../src/server/db/schema";
import {
  DEMO_EMAIL_DOMAIN,
  demoAdmin,
  demoEmail,
  demoGuardian,
  demoTutors,
  type DemoTutor,
} from "./demo-data";

const DEFAULT_PASSWORD = "tutorbase-demo-2026";

async function createUser(
  tx: Transaction,
  input: {
    account: string;
    fullName: string;
    role: "guardian" | "tutor" | "admin";
    phone?: string;
  },
  passwordHash: string,
): Promise<string> {
  const [user] = await tx
    .insert(s.users)
    .values({
      email: demoEmail(input.account),
      fullName: input.fullName,
      role: input.role,
      phone: input.phone ?? null,
      passwordHash,
      emailVerifiedAt: new Date(),
    })
    .returning({ id: s.users.id });
  if (!user) throw new Error(`Could not create demo user ${input.account}`);
  return user.id;
}

async function createTutor(
  tx: Transaction,
  tutor: DemoTutor,
  passwordHash: string,
  subjectIds: Map<string, string>,
): Promise<void> {
  const userId = await createUser(tx, { ...tutor, role: "tutor" }, passwordHash);
  const now = new Date();
  const [profile] = await tx
    .insert(s.tutorProfiles)
    .values({
      userId,
      slug: tutor.slug,
      status: tutor.status,
      headline: tutor.headline,
      bio: tutor.bio,
      education: tutor.education,
      languages: tutor.languages,
      offersOnline: tutor.offersOnline,
      offersInPerson: tutor.offersInPerson,
      city: tutor.city,
      meetingUrl: tutor.offersOnline ? `https://meet.example.com/${tutor.slug}` : null,
      applicationNote: "Demonstracinė paraiška.",
      isDemo: true,
      submittedAt: now,
      approvedAt: tutor.status === "approved" ? now : null,
    })
    .returning({ id: s.tutorProfiles.id });
  if (!profile) throw new Error(`Could not create demo tutor ${tutor.slug}`);

  await tx.insert(s.tutorSubjects).values(
    tutor.offers.map((offer) => {
      const subjectId = subjectIds.get(offer.subject);
      if (!subjectId) throw new Error(`Unknown subject ${offer.subject}`);
      return {
        tutorProfileId: profile.id,
        subjectId,
        minLevel: offer.minLevel,
        maxLevel: offer.maxLevel,
        hourlyRateCents: offer.hourlyRateCents,
        examTracks: offer.examTracks,
      };
    }),
  );
  await tx
    .insert(s.availabilityRules)
    .values(tutor.rules.map((rule) => ({ ...rule, tutorProfileId: profile.id })));
}

async function createGuardian(
  tx: Transaction,
  passwordHash: string,
  adminId: string,
): Promise<void> {
  const userId = await createUser(tx, { ...demoGuardian, role: "guardian" }, passwordHash);
  const [guardian] = await tx
    .insert(s.guardians)
    // The demo family is an established client, so its prices are the list prices.
    .values({ userId, welcomeOfferEnabled: false })
    .returning({ id: s.guardians.id });
  if (!guardian) throw new Error("Could not create demo guardian");

  const [student] = await tx
    .insert(s.studentProfiles)
    .values({ guardianId: guardian.id, ...demoGuardian.student })
    .returning({ id: s.studentProfiles.id });
  if (!student) throw new Error("Could not create demo student");

  const version = policy.consent.documentVersion;
  await tx.insert(s.consents).values([
    { userId, kind: "terms", documentVersion: version },
    { userId, kind: "privacy", documentVersion: version },
    { userId, kind: "guardian_for_minor", documentVersion: version, studentProfileId: student.id },
  ]);
  await tx.insert(s.packageCredits).values({
    guardianId: guardian.id,
    deltaCents: demoGuardian.startingCreditCents,
    reason: "admin_adjustment",
    note: "Demonstracinis balansas",
    createdByUserId: adminId,
  });
}

/** Deletes every demo account and everything hanging off it. Real data is never touched. */
export async function removeDemoData(tx: Transaction): Promise<number> {
  const demoUsers = await tx
    .select({ id: s.users.id })
    .from(s.users)
    .where(like(s.users.email, `%@${DEMO_EMAIL_DOMAIN}`));
  const userIds = demoUsers.map((user) => user.id);
  if (userIds.length === 0) return 0;

  const guardianIds = (
    await tx
      .select({ id: s.guardians.id })
      .from(s.guardians)
      .where(inArray(s.guardians.userId, userIds))
  ).map((row) => row.id);
  const tutorIds = (
    await tx
      .select({ id: s.tutorProfiles.id })
      .from(s.tutorProfiles)
      .where(inArray(s.tutorProfiles.userId, userIds))
  ).map((row) => row.id);

  const lessonIds = new Set<string>();
  if (guardianIds.length > 0) {
    const rows = await tx
      .select({ id: s.lessons.id })
      .from(s.lessons)
      .where(inArray(s.lessons.guardianId, guardianIds));
    rows.forEach((row) => lessonIds.add(row.id));
  }
  if (tutorIds.length > 0) {
    const rows = await tx
      .select({ id: s.lessons.id })
      .from(s.lessons)
      .where(inArray(s.lessons.tutorProfileId, tutorIds));
    rows.forEach((row) => lessonIds.add(row.id));
  }
  const lessons = [...lessonIds];

  if (guardianIds.length > 0) {
    const paymentIds = (
      await tx
        .select({ id: s.payments.id })
        .from(s.payments)
        .where(inArray(s.payments.guardianId, guardianIds))
    ).map((row) => row.id);
    if (paymentIds.length > 0) {
      await tx.delete(s.refunds).where(inArray(s.refunds.paymentId, paymentIds));
      await tx.delete(s.payments).where(inArray(s.payments.id, paymentIds));
    }
    await tx.delete(s.packageCredits).where(inArray(s.packageCredits.guardianId, guardianIds));
    await tx.delete(s.packages).where(inArray(s.packages.guardianId, guardianIds));
  }
  if (lessons.length > 0) {
    await tx.delete(s.payments).where(inArray(s.payments.lessonId, lessons));
    await tx.delete(s.packageCredits).where(inArray(s.packageCredits.lessonId, lessons));
    await tx.delete(s.lessons).where(inArray(s.lessons.id, lessons));
  }
  await tx.delete(s.requests).where(like(s.requests.contactEmail, `%@${DEMO_EMAIL_DOMAIN}`));
  await tx.delete(s.emailEvents).where(like(s.emailEvents.toEmail, `%@${DEMO_EMAIL_DOMAIN}`));
  await tx.delete(s.users).where(inArray(s.users.id, userIds));
  return userIds.length;
}

async function seed(): Promise<void> {
  if (env.NODE_ENV === "production") {
    throw new Error("Refusing to seed demo data when NODE_ENV=production.");
  }
  const password = process.env.SEED_PASSWORD ?? DEFAULT_PASSWORD;
  const passwordHash = await hashPassword(password);

  await db.transaction(async (tx) => {
    await removeDemoData(tx);
    await syncSubjects(tx);
    const subjectRows = await tx
      .select({ id: s.subjects.id, key: s.subjects.key })
      .from(s.subjects);
    const subjectIds = new Map(subjectRows.map((row) => [row.key, row.id]));

    const adminId = await createUser(tx, { ...demoAdmin, role: "admin" }, passwordHash);
    await createGuardian(tx, passwordHash, adminId);
    for (const tutor of demoTutors) await createTutor(tx, tutor, passwordHash, subjectIds);

    const mathematics = subjectIds.get("mathematics");
    if (!mathematics) throw new Error("Subject catalogue is missing mathematics");
    await tx.insert(s.requests).values({
      contactName: "Demo Užklausa",
      contactEmail: demoEmail("uzklausa"),
      contactPhone: "+37060000001",
      subjectId: mathematics,
      level: 10,
      goal: "exam_pupp",
      format: "online",
      scheduleSlots: ["weekday_evening", "weekend_morning"],
      message: "Demonstracinė užklausa administratoriaus eilei parodyti.",
      privacyConsentAt: new Date(),
    });
  });

  const accounts = [demoAdmin.account, demoGuardian.account, ...demoTutors.map((t) => t.account)];
  process.stdout.write(
    [
      "Demo data created. Sign in with any of these accounts:",
      ...accounts.map((account) => `  ${demoEmail(account)}`),
      `Password: ${password}`,
      "",
    ].join("\n"),
  );
}

async function remove(): Promise<void> {
  const removed = await db.transaction(removeDemoData);
  process.stdout.write(`Removed ${removed} demo accounts and their data.\n`);
}

try {
  await (process.argv.includes("--remove") ? remove() : seed());
} finally {
  await closeDatabase();
}
