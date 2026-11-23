import { and, eq, gte, inArray, isNotNull, isNull, or } from "drizzle-orm";
import { err, ok, type Result } from "@/domain/result";
import { verifyPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import {
  authTokens,
  consents,
  guardians,
  lessonNotes,
  lessons,
  packageCredits,
  payments,
  requests,
  reviews,
  sessions,
  studentProfiles,
  tutorPhotos,
  tutorProfiles,
  users,
} from "@/server/db/schema";

/**
 * Everything stored about a person, as plain data for a JSON download (GDPR access and
 * portability). Internal ids of other people are left out.
 */
export async function exportAccountData(userId: string) {
  const [user] = await db
    .select({
      email: users.email,
      fullName: users.fullName,
      phone: users.phone,
      role: users.role,
      locale: users.locale,
      createdAt: users.createdAt,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(eq(users.id, userId));
  const [guardian] = await db
    .select({ id: guardians.id })
    .from(guardians)
    .where(eq(guardians.userId, userId));
  const [tutor] = await db.select().from(tutorProfiles).where(eq(tutorProfiles.userId, userId));
  const [ownStudent] = await db
    .select({ id: studentProfiles.id })
    .from(studentProfiles)
    .where(eq(studentProfiles.userId, userId));

  const lessonOwner = guardian
    ? eq(lessons.guardianId, guardian.id)
    : tutor
      ? eq(lessons.tutorProfileId, tutor.id)
      : ownStudent
        ? eq(lessons.studentProfileId, ownStudent.id)
        : null;

  return {
    exportedAt: new Date().toISOString(),
    account: user ?? null,
    consents: await db
      .select({
        kind: consents.kind,
        documentVersion: consents.documentVersion,
        grantedAt: consents.grantedAt,
        revokedAt: consents.revokedAt,
      })
      .from(consents)
      .where(eq(consents.userId, userId)),
    students: guardian
      ? await db
          .select({
            firstName: studentProfiles.firstName,
            level: studentProfiles.level,
            birthYear: studentProfiles.birthYear,
            learningNotes: studentProfiles.learningNotes,
            archivedAt: studentProfiles.archivedAt,
          })
          .from(studentProfiles)
          .where(eq(studentProfiles.guardianId, guardian.id))
      : [],
    tutorProfile: tutor
      ? {
          headline: tutor.headline,
          bio: tutor.bio,
          education: tutor.education,
          languages: tutor.languages,
          city: tutor.city,
          meetingUrl: tutor.meetingUrl,
          applicationNote: tutor.applicationNote,
          status: tutor.status,
        }
      : null,
    requests: guardian
      ? await db
          .select({
            createdAt: requests.createdAt,
            level: requests.level,
            goal: requests.goal,
            format: requests.format,
            city: requests.city,
            message: requests.message,
            status: requests.status,
          })
          .from(requests)
          .where(eq(requests.guardianId, guardian.id))
      : [],
    lessons: lessonOwner
      ? await db
          .select({
            startsAt: lessons.startsAt,
            endsAt: lessons.endsAt,
            format: lessons.format,
            status: lessons.status,
            priceCents: lessons.priceCents,
            discountCents: lessons.discountCents,
          })
          .from(lessons)
          .where(lessonOwner)
      : [],
    payments: guardian
      ? await db
          .select({
            invoiceNumber: payments.invoiceNumber,
            amountCents: payments.amountCents,
            refundedCents: payments.refundedCents,
            status: payments.status,
            paidAt: payments.paidAt,
          })
          .from(payments)
          .where(eq(payments.guardianId, guardian.id))
      : [],
    balanceLedger: guardian
      ? await db
          .select({
            deltaCents: packageCredits.deltaCents,
            reason: packageCredits.reason,
            createdAt: packageCredits.createdAt,
          })
          .from(packageCredits)
          .where(eq(packageCredits.guardianId, guardian.id))
      : [],
    reviews: await db
      .select({
        rating: reviews.rating,
        body: reviews.body,
        status: reviews.status,
        createdAt: reviews.createdAt,
      })
      .from(reviews)
      .where(eq(reviews.authorUserId, userId)),
  };
}

const ANONYMOUS_NAME = "Ištrinta paskyra";
const anonymousEmail = (userId: string): string => `deleted-${userId}@deleted.invalid`;

export type DeletionError = "wrong_password" | "has_upcoming_lessons";

/**
 * Deletes an account by erasing its personal data in place. Lessons and payments are kept
 * without any identifying detail, because accounting records must outlive the account.
 * A guardian's students, including any student logins, are erased with them.
 */
export async function deleteAccount(
  userId: string,
  password: string,
  now: Date = new Date(),
): Promise<Result<null, DeletionError>> {
  const [user] = await db
    .select({ passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.id, userId));
  if (!user?.passwordHash || !(await verifyPassword(user.passwordHash, password))) {
    return err("wrong_password");
  }

  return db.transaction(async (tx) => {
    const [guardian] = await tx
      .select({ id: guardians.id })
      .from(guardians)
      .where(eq(guardians.userId, userId));
    const [tutor] = await tx
      .select({ id: tutorProfiles.id })
      .from(tutorProfiles)
      .where(eq(tutorProfiles.userId, userId));

    const party = or(
      guardian ? eq(lessons.guardianId, guardian.id) : undefined,
      tutor ? eq(lessons.tutorProfileId, tutor.id) : undefined,
    );
    if (party) {
      const [upcoming] = await tx
        .select({ id: lessons.id })
        .from(lessons)
        .where(
          and(party, inArray(lessons.status, ["requested", "confirmed"]), gte(lessons.endsAt, now)),
        )
        .limit(1);
      if (upcoming) return err("has_upcoming_lessons");
    }

    const erasedUserIds = [userId];
    if (guardian) {
      const studentLogins = await tx
        .select({ userId: studentProfiles.userId })
        .from(studentProfiles)
        .where(and(eq(studentProfiles.guardianId, guardian.id), isNotNull(studentProfiles.userId)));
      for (const login of studentLogins) {
        if (login.userId) erasedUserIds.push(login.userId);
      }
      await tx
        .update(studentProfiles)
        .set({ firstName: ANONYMOUS_NAME, learningNotes: null, archivedAt: now, userId: null })
        .where(eq(studentProfiles.guardianId, guardian.id));

      const guardianLessons = tx
        .select({ id: lessons.id })
        .from(lessons)
        .where(eq(lessons.guardianId, guardian.id));
      await tx.delete(lessonNotes).where(inArray(lessonNotes.lessonId, guardianLessons));
      await tx
        .update(requests)
        .set({
          contactName: ANONYMOUS_NAME,
          contactEmail: anonymousEmail(userId),
          contactPhone: "+37000000000",
          message: null,
          city: null,
          status: "closed",
        })
        .where(eq(requests.guardianId, guardian.id));
    }
    if (tutor) {
      await tx.delete(tutorPhotos).where(eq(tutorPhotos.tutorProfileId, tutor.id));
      await tx
        .update(tutorProfiles)
        .set({
          status: "suspended",
          headline: "",
          bio: "",
          education: "",
          city: null,
          offersInPerson: false,
          offersOnline: true,
          meetingUrl: null,
          applicationNote: null,
        })
        .where(eq(tutorProfiles.id, tutor.id));
    }

    await tx.delete(reviews).where(eq(reviews.authorUserId, userId));
    await tx
      .update(consents)
      .set({ revokedAt: now })
      .where(and(eq(consents.userId, userId), isNull(consents.revokedAt)));
    for (const id of erasedUserIds) {
      await tx.delete(sessions).where(eq(sessions.userId, id));
      await tx.delete(authTokens).where(eq(authTokens.userId, id));
      await tx
        .update(users)
        .set({
          email: anonymousEmail(id),
          fullName: ANONYMOUS_NAME,
          phone: null,
          passwordHash: null,
          status: "deleted",
          deletedAt: now,
        })
        .where(eq(users.id, id));
    }
    return ok(null);
  });
}
