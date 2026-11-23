import { and, desc, eq, inArray } from "drizzle-orm";
import type { SubjectKey } from "@/content/subjects";
import { db } from "@/server/db/client";
import { requests, subjects, tutorProfiles, users } from "@/server/db/schema";

/** A guardian's open requests, with the matched tutor when there is one. */
export async function listGuardianRequests(guardianId: string) {
  const rows = await db
    .select({
      id: requests.id,
      status: requests.status,
      subjectKey: subjects.key,
      tutorName: users.fullName,
      tutorSlug: tutorProfiles.slug,
    })
    .from(requests)
    .innerJoin(subjects, eq(subjects.id, requests.subjectId))
    .leftJoin(tutorProfiles, eq(tutorProfiles.id, requests.matchedTutorProfileId))
    .leftJoin(users, eq(users.id, tutorProfiles.userId))
    .where(
      and(
        eq(requests.guardianId, guardianId),
        inArray(requests.status, ["new", "in_review", "matched"]),
      ),
    )
    .orderBy(desc(requests.createdAt));
  return rows.map((row) => ({ ...row, subjectKey: row.subjectKey as SubjectKey }));
}
