import { and, desc, eq, inArray } from "drizzle-orm";
import { listTutorOffers } from "@/features/teach/service";
import { recordAudit, type AuditAction } from "@/server/audit";
import { db } from "@/server/db/client";
import { tutorProfiles, users } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";

type TutorStatus = (typeof tutorProfiles.status.enumValues)[number];

export async function listApplications(statuses: TutorStatus[]) {
  return db
    .select({
      id: tutorProfiles.id,
      slug: tutorProfiles.slug,
      status: tutorProfiles.status,
      submittedAt: tutorProfiles.submittedAt,
      isDemo: tutorProfiles.isDemo,
      name: users.fullName,
    })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(inArray(tutorProfiles.status, statuses))
    .orderBy(desc(tutorProfiles.submittedAt))
    .limit(200);
}

export async function getApplication(tutorProfileId: string) {
  const [row] = await db
    .select({
      profile: tutorProfiles,
      name: users.fullName,
      email: users.email,
      phone: users.phone,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(eq(tutorProfiles.id, tutorProfileId))
    .limit(1);
  if (!row) return null;
  return { ...row, offers: await listTutorOffers(tutorProfileId) };
}

export type TutorDecision = "approve" | "reject" | "suspend" | "reinstate";

const DECISIONS: Record<
  TutorDecision,
  { from: TutorStatus[]; to: TutorStatus; audit: AuditAction }
> = {
  approve: { from: ["pending"], to: "approved", audit: "tutor.approved" },
  reject: { from: ["pending"], to: "rejected", audit: "tutor.rejected" },
  suspend: { from: ["approved"], to: "suspended", audit: "tutor.suspended" },
  reinstate: { from: ["suspended"], to: "approved", audit: "tutor.reinstated" },
};

/**
 * Moves a tutor profile between statuses. Approval is the only way a profile becomes public.
 * Returns the queued email ids, or null when the profile was not in a status that allows it.
 */
export async function decideOnTutor(input: {
  tutorProfileId: string;
  adminUserId: string;
  decision: TutorDecision;
  reason: string | null;
}): Promise<(string | null)[] | null> {
  const rule = DECISIONS[input.decision];
  return db.transaction(async (tx) => {
    const [profile] = await tx
      .update(tutorProfiles)
      .set({
        status: rule.to,
        rejectionReason: input.decision === "reject" ? input.reason : null,
        ...(input.decision === "approve" ? { approvedAt: new Date() } : {}),
      })
      .where(
        and(eq(tutorProfiles.id, input.tutorProfileId), inArray(tutorProfiles.status, rule.from)),
      )
      .returning({ id: tutorProfiles.id, userId: tutorProfiles.userId });
    if (!profile) return null;

    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: rule.audit,
      entityType: "tutor_profile",
      entityId: profile.id,
    });

    const [tutor] = await tx
      .select({ email: users.email, name: users.fullName })
      .from(users)
      .where(eq(users.id, profile.userId));
    if (!tutor) return [];
    if (input.decision === "approve") {
      return [
        await queueEmail(tx, {
          template: "application_approved",
          to: tutor.email,
          userId: profile.userId,
          props: { name: tutor.name, url: absoluteUrl("/teach/availability") },
        }),
      ];
    }
    if (input.decision === "reject" && input.reason) {
      return [
        await queueEmail(tx, {
          template: "application_rejected",
          to: tutor.email,
          userId: profile.userId,
          props: { name: tutor.name, reason: input.reason },
        }),
      ];
    }
    return [];
  });
}
