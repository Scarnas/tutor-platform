import { and, asc, eq, isNull } from "drizzle-orm";
import { policy } from "@/config/policy";
import { canHaveOwnLogin, isMinor } from "@/domain/consent";
import { err, ok, type Result } from "@/domain/result";
import { issueAuthToken } from "@/server/auth/tokens";
import { db } from "@/server/db/client";
import { consents, studentProfiles, users } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";

export type StudentInput = {
  firstName: string;
  level: number;
  birthYear: number;
  learningNotes: string | null;
};

export async function listStudents(guardianId: string) {
  return db
    .select({
      id: studentProfiles.id,
      firstName: studentProfiles.firstName,
      level: studentProfiles.level,
      birthYear: studentProfiles.birthYear,
      learningNotes: studentProfiles.learningNotes,
      loginEmail: users.email,
    })
    .from(studentProfiles)
    .leftJoin(users, eq(users.id, studentProfiles.userId))
    .where(and(eq(studentProfiles.guardianId, guardianId), isNull(studentProfiles.archivedAt)))
    .orderBy(asc(studentProfiles.createdAt));
}

export type StudentListItem = Awaited<ReturnType<typeof listStudents>>[number];

/**
 * Adds a student. For anyone who may be under 18 the guardian's consent is required and is
 * recorded with the policy version in force, in the same transaction as the profile.
 */
export async function createStudent(
  guardian: { guardianId: string; userId: string },
  input: StudentInput,
  consentGiven: boolean,
  now: Date = new Date(),
): Promise<Result<{ studentProfileId: string }, "consent_required">> {
  const minor = isMinor(input.birthYear, now);
  if (minor && !consentGiven) return err("consent_required");

  return db.transaction(async (tx) => {
    const [student] = await tx
      .insert(studentProfiles)
      .values({ guardianId: guardian.guardianId, ...input })
      .returning({ id: studentProfiles.id });
    if (!student) throw new Error("Student insert returned no row");
    if (minor) {
      await tx.insert(consents).values({
        userId: guardian.userId,
        studentProfileId: student.id,
        kind: "guardian_for_minor",
        documentVersion: policy.consent.documentVersion,
      });
    }
    return ok({ studentProfileId: student.id });
  });
}

const ownedBy = (studentProfileId: string, guardianId: string) =>
  and(
    eq(studentProfiles.id, studentProfileId),
    eq(studentProfiles.guardianId, guardianId),
    isNull(studentProfiles.archivedAt),
  );

export async function updateStudent(
  guardianId: string,
  studentProfileId: string,
  input: Pick<StudentInput, "firstName" | "level" | "learningNotes">,
): Promise<boolean> {
  const updated = await db
    .update(studentProfiles)
    .set(input)
    .where(ownedBy(studentProfileId, guardianId))
    .returning({ id: studentProfiles.id });
  return updated.length > 0;
}

/** Hides a student from the account. Past lessons keep pointing at the archived profile. */
export async function archiveStudent(
  guardianId: string,
  studentProfileId: string,
): Promise<boolean> {
  const archived = await db
    .update(studentProfiles)
    .set({ archivedAt: new Date(), learningNotes: null })
    .where(ownedBy(studentProfileId, guardianId))
    .returning({ id: studentProfiles.id });
  return archived.length > 0;
}

export type InviteError = "not_found" | "too_young" | "already_invited" | "email_taken";

/**
 * Gives a student aged 16 or over their own read-only login. The account has no password
 * until the student follows the emailed link and sets one.
 */
export async function inviteStudent(
  guardian: { guardianId: string; fullName: string },
  studentProfileId: string,
  email: string,
  now: Date = new Date(),
): Promise<Result<{ emailEventId: string | null }, InviteError>> {
  return db.transaction(async (tx) => {
    const [student] = await tx
      .select()
      .from(studentProfiles)
      .where(ownedBy(studentProfileId, guardian.guardianId))
      .for("update");
    if (!student) return err("not_found");
    if (student.userId) return err("already_invited");
    if (!canHaveOwnLogin(student.birthYear, now, policy.consent.minimumStudentLoginAge)) {
      return err("too_young");
    }

    const [user] = await tx
      .insert(users)
      .values({ email, role: "student", fullName: student.firstName })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id });
    if (!user) return err("email_taken");

    await tx
      .update(studentProfiles)
      .set({ userId: user.id })
      .where(eq(studentProfiles.id, student.id));
    const token = await issueAuthToken(tx, {
      userId: user.id,
      kind: "student_invite",
      ttlMinutes: policy.auth.studentInviteDays * 24 * 60,
      now,
    });
    const emailEventId = await queueEmail(tx, {
      template: "student_invite",
      to: email,
      userId: user.id,
      props: {
        studentName: student.firstName,
        guardianName: guardian.fullName,
        url: absoluteUrl({ pathname: "/accept-invite", query: { token } }),
      },
    });
    return ok({ emailEventId });
  });
}
