import { execFileSync } from "node:child_process";
import { eq, sql } from "drizzle-orm";
import { runMigrations } from "../../scripts/migrate";
import { demoEmail } from "../../scripts/demo-data";

/**
 * Resets the test database to a known state before the e2e server starts: migrations, an
 * empty schema, the demo seed, and one lesson in the past so the "after the lesson" flows have
 * something to work on. DATABASE_URL already points at the test database here.
 */
const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || databaseUrl !== process.env.TEST_DATABASE_URL) {
  throw new Error("e2e preparation must run with DATABASE_URL set to TEST_DATABASE_URL");
}

await runMigrations(databaseUrl);

const { closeDatabase, db } = await import("../../src/server/db/client");
const s = await import("../../src/server/db/schema");

await db.execute(sql`
  TRUNCATE users, requests, lessons, lesson_notes, reviews, packages, package_credits, payments,
    refunds, webhook_events, audit_log, email_events, rate_limits, site_events, promo_codes, lesson_series, tutor_photos RESTART IDENTITY CASCADE
`);

// The seed runs as its own process; this one keeps its connection for the rows added below.
execFileSync("npx", ["tsx", "scripts/seed.ts"], {
  stdio: "inherit",
  env: { ...process.env, NODE_ENV: "test" },
});

const [guardian] = await db
  .select({ guardianId: s.guardians.id, studentId: s.studentProfiles.id })
  .from(s.guardians)
  .innerJoin(s.users, eq(s.users.id, s.guardians.userId))
  .innerJoin(s.studentProfiles, eq(s.studentProfiles.guardianId, s.guardians.id))
  .where(eq(s.users.email, demoEmail("tevai")));
const [tutor] = await db
  .select({ tutorProfileId: s.tutorProfiles.id, subjectId: s.tutorSubjects.subjectId })
  .from(s.tutorProfiles)
  .innerJoin(s.tutorSubjects, eq(s.tutorSubjects.tutorProfileId, s.tutorProfiles.id))
  .innerJoin(s.subjects, eq(s.subjects.id, s.tutorSubjects.subjectId))
  .where(eq(s.tutorProfiles.slug, "jonas-pavyzdys"))
  .orderBy(s.subjects.sortOrder)
  .limit(1);
if (!guardian || !tutor) throw new Error("Demo seed did not produce the expected accounts");

const yesterday = new Date(Date.now() - 26 * 3_600_000);
yesterday.setUTCMinutes(0, 0, 0);
await db.insert(s.lessons).values({
  tutorProfileId: tutor.tutorProfileId,
  studentProfileId: guardian.studentId,
  guardianId: guardian.guardianId,
  subjectId: tutor.subjectId,
  startsAt: yesterday,
  endsAt: new Date(yesterday.getTime() + 3_600_000),
  format: "online",
  status: "confirmed",
  paymentMethod: "credit",
  priceCents: 2500,
  tutorPayoutCents: 1875,
});
await closeDatabase();

const mailpit = process.env.MAILPIT_URL ?? "http://localhost:8025";
await fetch(`${mailpit}/api/v1/messages`, { method: "DELETE" });
process.stdout.write("e2e database prepared.\n");
