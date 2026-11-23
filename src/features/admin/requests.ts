import { and, count, desc, eq, inArray } from "drizzle-orm";
import type { SubjectKey } from "@/content/subjects";
import type { ExamTrack, RequestGoal } from "@/domain/levels";
import { rankTutors, type MatchCandidate, type MatchResult } from "@/domain/matching";
import { isScheduleSlot } from "@/domain/schedule-slots";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db/client";
import {
  availabilityRules,
  requests,
  subjects,
  tutorProfiles,
  tutorSubjects,
  users,
} from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";

type RequestStatus = (typeof requests.status.enumValues)[number];

const requestColumns = {
  id: requests.id,
  status: requests.status,
  createdAt: requests.createdAt,
  contactName: requests.contactName,
  contactEmail: requests.contactEmail,
  contactPhone: requests.contactPhone,
  subjectId: requests.subjectId,
  subjectKey: subjects.key,
  level: requests.level,
  goal: requests.goal,
  format: requests.format,
  city: requests.city,
  scheduleSlots: requests.scheduleSlots,
  message: requests.message,
  adminNote: requests.adminNote,
  guardianId: requests.guardianId,
  matchedTutorProfileId: requests.matchedTutorProfileId,
};

export async function listRequests(statuses: RequestStatus[]) {
  const rows = await db
    .select(requestColumns)
    .from(requests)
    .innerJoin(subjects, eq(subjects.id, requests.subjectId))
    .where(inArray(requests.status, statuses))
    .orderBy(desc(requests.createdAt))
    .limit(200);
  return rows.map((row) => ({ ...row, subjectKey: row.subjectKey as SubjectKey }));
}

export async function getRequest(requestId: string) {
  const [row] = await db
    .select(requestColumns)
    .from(requests)
    .innerJoin(subjects, eq(subjects.id, requests.subjectId))
    .where(eq(requests.id, requestId))
    .limit(1);
  return row ? { ...row, subjectKey: row.subjectKey as SubjectKey } : null;
}

export type AdminRequest = NonNullable<Awaited<ReturnType<typeof getRequest>>>;
export type TutorSuggestion = MatchResult & { name: string; slug: string };

/** Approved tutors who can take this request, best match first. The admin decides. */
export async function suggestTutors(request: AdminRequest): Promise<TutorSuggestion[]> {
  const offering = await db
    .select({
      tutorProfileId: tutorProfiles.id,
      name: users.fullName,
      slug: tutorProfiles.slug,
      offersOnline: tutorProfiles.offersOnline,
      offersInPerson: tutorProfiles.offersInPerson,
      city: tutorProfiles.city,
      subjectId: tutorSubjects.subjectId,
      minLevel: tutorSubjects.minLevel,
      maxLevel: tutorSubjects.maxLevel,
      hourlyRateCents: tutorSubjects.hourlyRateCents,
      examTracks: tutorSubjects.examTracks,
    })
    .from(tutorProfiles)
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .innerJoin(tutorSubjects, eq(tutorSubjects.tutorProfileId, tutorProfiles.id))
    .where(
      and(
        eq(tutorProfiles.status, "approved"),
        eq(users.status, "active"),
        eq(tutorSubjects.subjectId, request.subjectId),
      ),
    );
  if (offering.length === 0) return [];

  const rules = await db
    .select()
    .from(availabilityRules)
    .where(
      inArray(
        availabilityRules.tutorProfileId,
        offering.map((tutor) => tutor.tutorProfileId),
      ),
    );

  const candidates: MatchCandidate[] = offering.map((tutor) => ({
    tutorProfileId: tutor.tutorProfileId,
    offersOnline: tutor.offersOnline,
    offersInPerson: tutor.offersInPerson,
    city: tutor.city,
    subjects: [{ ...tutor, examTracks: tutor.examTracks as ExamTrack[] }],
    rules: rules.filter((rule) => rule.tutorProfileId === tutor.tutorProfileId),
  }));

  const ranked = rankTutors(
    {
      subjectId: request.subjectId,
      level: request.level,
      goal: request.goal as RequestGoal,
      format: request.format,
      city: request.city,
      scheduleSlots: request.scheduleSlots.filter(isScheduleSlot),
    },
    candidates,
  );
  return ranked.flatMap((result) => {
    const tutor = offering.find((candidate) => candidate.tutorProfileId === result.tutorProfileId);
    return tutor ? [{ ...result, name: tutor.name, slug: tutor.slug }] : [];
  });
}

/** Records the chosen tutor and emails the requester a link to that tutor's profile. */
export async function matchRequest(input: {
  requestId: string;
  tutorProfileId: string;
  adminUserId: string;
}): Promise<(string | null)[] | null> {
  return db.transaction(async (tx) => {
    const [tutor] = await tx
      .select({ name: users.fullName, slug: tutorProfiles.slug })
      .from(tutorProfiles)
      .innerJoin(users, eq(users.id, tutorProfiles.userId))
      .where(and(eq(tutorProfiles.id, input.tutorProfileId), eq(tutorProfiles.status, "approved")));
    if (!tutor) return null;

    const [request] = await tx
      .update(requests)
      .set({
        status: "matched",
        matchedTutorProfileId: input.tutorProfileId,
        matchedAt: new Date(),
      })
      .where(
        and(
          eq(requests.id, input.requestId),
          inArray(requests.status, ["new", "in_review", "matched"]),
        ),
      )
      .returning({
        id: requests.id,
        contactName: requests.contactName,
        contactEmail: requests.contactEmail,
        subjectId: requests.subjectId,
      });
    if (!request) return null;

    const [subject] = await tx
      .select({ key: subjects.key })
      .from(subjects)
      .where(eq(subjects.id, request.subjectId));
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: "request.matched",
      entityType: "request",
      entityId: request.id,
    });
    return [
      await queueEmail(tx, {
        template: "tutor_matched",
        to: request.contactEmail,
        props: {
          name: request.contactName,
          tutorName: tutor.name,
          subjectKey: (subject?.key ?? "mathematics") as SubjectKey,
          url: absoluteUrl({ pathname: "/tutor/[slug]", params: { slug: tutor.slug } }),
        },
      }),
    ];
  });
}

export async function updateRequest(input: {
  requestId: string;
  /** Left out to keep the current status and only save the note. */
  status?: "in_review" | "closed";
  adminNote: string | null;
  adminUserId: string;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(requests)
      .set({ adminNote: input.adminNote, ...(input.status ? { status: input.status } : {}) })
      .where(eq(requests.id, input.requestId))
      .returning({ id: requests.id });
    if (updated.length === 0) return false;
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: "request.status_changed",
      entityType: "request",
      entityId: input.requestId,
      metadata: { status: input.status ?? null },
    });
    return true;
  });
}

export async function countOpenRequests(): Promise<number> {
  const [row] = await db
    .select({ total: count() })
    .from(requests)
    .where(inArray(requests.status, ["new", "in_review"]));
  return row?.total ?? 0;
}
