import { eq, inArray } from "drizzle-orm";
import { env } from "@/config/env";
import { policy } from "@/config/policy";
import { offerScope } from "@/domain/levels";
import { queueVerificationEmail } from "@/features/auth/service";
import { slugify, uniqueSlug } from "@/lib/slug";
import { hashPassword } from "@/server/auth/password";
import { db } from "@/server/db/client";
import { consents, subjects, tutorProfiles, tutorSubjects, users } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";
import type { TutorApplicationInput } from "./schema";

/**
 * Creates a tutor account with a profile awaiting review. The profile is invisible to the
 * public until an admin approves it. As with guardian registration, an email that is already
 * registered creates nothing and reveals nothing.
 */
export async function submitTutorApplication(
  input: TutorApplicationInput,
): Promise<{ emailEventIds: (string | null)[] }> {
  const passwordHash = await hashPassword(input.password);

  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        role: "tutor",
        fullName: input.fullName,
        phone: input.phone,
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, fullName: users.fullName });
    if (!user) return { emailEventIds: [] };

    await tx.insert(consents).values(
      (["terms", "privacy"] as const).map((kind) => ({
        userId: user.id,
        kind,
        documentVersion: policy.consent.documentVersion,
      })),
    );

    const slug = await uniqueSlug(slugify(input.fullName), async (candidate) => {
      const [taken] = await tx
        .select({ id: tutorProfiles.id })
        .from(tutorProfiles)
        .where(eq(tutorProfiles.slug, candidate))
        .limit(1);
      return taken !== undefined;
    });

    const [profile] = await tx
      .insert(tutorProfiles)
      .values({
        userId: user.id,
        slug,
        status: "pending",
        education: input.education,
        applicationNote: input.applicationNote,
        languages: input.languages,
        offersOnline: input.offersOnline === "on",
        offersInPerson: input.offersInPerson === "on",
        city: input.offersInPerson === "on" ? input.city : null,
        submittedAt: new Date(),
      })
      .returning({ id: tutorProfiles.id });
    if (!profile) throw new Error("Tutor profile insert returned no row");

    const subjectRows = await tx
      .select({ id: subjects.id, category: subjects.category })
      .from(subjects)
      .where(inArray(subjects.key, input.subjects));
    await tx.insert(tutorSubjects).values(
      subjectRows.map((subject) =>
        offerScope(
          {
            tutorProfileId: profile.id,
            subjectId: subject.id,
            minLevel: input.minLevel,
            maxLevel: input.maxLevel,
            hourlyRateCents: input.hourlyRate * 100,
          },
          subject.category === "university",
        ),
      ),
    );

    return {
      emailEventIds: [
        await queueVerificationEmail(tx, user),
        await queueEmail(tx, {
          template: "application_received",
          to: user.email,
          userId: user.id,
          props: { name: user.fullName, url: absoluteUrl("/teach") },
        }),
        await queueEmail(tx, {
          template: "application_received_admin",
          to: env.ADMIN_EMAIL,
          props: {
            tutorName: user.fullName,
            url: absoluteUrl({ pathname: "/admin/applications/[id]", params: { id: profile.id } }),
          },
        }),
      ],
    };
  });
}
