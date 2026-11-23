import { and, desc, eq } from "drizzle-orm";
import { canReviewLesson } from "@/domain/lesson-status";
import { err, ok, type Result } from "@/domain/result";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db/client";
import { isUniqueViolation } from "@/server/db/errors";
import { lessons, reviews, tutorProfiles, users } from "@/server/db/schema";

/**
 * A review can exist only for a completed lesson, one per lesson, and starts out pending:
 * nothing is public until an admin publishes it.
 */
export async function createReview(input: {
  lessonId: string;
  authorUserId: string;
  rating: number;
  body: string;
}): Promise<Result<null, "not_found" | "lesson_not_completed" | "already_reviewed">> {
  const [lesson] = await db
    .select({ status: lessons.status, tutorProfileId: lessons.tutorProfileId })
    .from(lessons)
    .where(eq(lessons.id, input.lessonId))
    .limit(1);
  if (!lesson) return err("not_found");
  if (!canReviewLesson(lesson.status)) return err("lesson_not_completed");

  try {
    await db.insert(reviews).values({ ...input, tutorProfileId: lesson.tutorProfileId });
  } catch (error) {
    if (isUniqueViolation(error)) return err("already_reviewed");
    throw error;
  }
  return ok(null);
}

export async function listReviewsForModeration(status: "pending" | "published" | "rejected") {
  return db
    .select({
      id: reviews.id,
      rating: reviews.rating,
      body: reviews.body,
      status: reviews.status,
      createdAt: reviews.createdAt,
      rejectionReason: reviews.rejectionReason,
      tutorName: users.fullName,
      tutorSlug: tutorProfiles.slug,
    })
    .from(reviews)
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, reviews.tutorProfileId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(eq(reviews.status, status))
    .orderBy(desc(reviews.createdAt))
    .limit(100);
}

/** Publishes or rejects a pending review. The text and the rating are never edited. */
export async function moderateReview(input: {
  reviewId: string;
  adminUserId: string;
  decision: "published" | "rejected";
  reason: string | null;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [review] = await tx
      .update(reviews)
      .set({
        status: input.decision,
        moderatedByUserId: input.adminUserId,
        moderatedAt: new Date(),
        rejectionReason: input.decision === "rejected" ? input.reason : null,
      })
      .where(and(eq(reviews.id, input.reviewId), eq(reviews.status, "pending")))
      .returning({ id: reviews.id });
    if (!review) return false;
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: input.decision === "published" ? "review.published" : "review.rejected",
      entityType: "review",
      entityId: review.id,
    });
    return true;
  });
}
