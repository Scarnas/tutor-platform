import { and, asc, eq, ne } from "drizzle-orm";
import { err, ok, type Result } from "@/domain/result";
import { recordAudit } from "@/server/audit";
import { db, type Executor } from "@/server/db/client";
import { tutorPhotos, tutorProfiles, users } from "@/server/db/schema";
import { toPortrait, type PortraitError } from "@/server/images";

/**
 * Stores a new portrait for review. It replaces any earlier photo that was still waiting or
 * was turned down; the approved photo stays public until this one is approved in its place.
 */
export async function uploadTutorPhoto(input: {
  tutorProfileId: string;
  file: Uint8Array;
}): Promise<Result<{ id: string }, PortraitError>> {
  const portrait = await toPortrait(input.file);
  if (!portrait.ok) return err(portrait.error);
  return db.transaction(async (tx) => {
    await tx
      .delete(tutorPhotos)
      .where(
        and(
          eq(tutorPhotos.tutorProfileId, input.tutorProfileId),
          ne(tutorPhotos.status, "approved"),
        ),
      );
    const [photo] = await tx
      .insert(tutorPhotos)
      .values({
        tutorProfileId: input.tutorProfileId,
        image: portrait.image,
        bytes: portrait.image.byteLength,
      })
      .returning({ id: tutorPhotos.id });
    if (!photo) throw new Error("Photo insert returned no row");
    return ok(photo);
  });
}

/** Approving a photo makes it the tutor's public portrait and deletes the one it replaces. */
export async function reviewTutorPhoto(input: {
  photoId: string;
  decision: "approve" | "reject";
  adminUserId: string;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const [photo] = await tx
      .select({ id: tutorPhotos.id, tutorProfileId: tutorPhotos.tutorProfileId })
      .from(tutorPhotos)
      .where(and(eq(tutorPhotos.id, input.photoId), eq(tutorPhotos.status, "pending")))
      .for("update");
    if (!photo) return false;

    if (input.decision === "approve") {
      await tx
        .delete(tutorPhotos)
        .where(
          and(
            eq(tutorPhotos.tutorProfileId, photo.tutorProfileId),
            eq(tutorPhotos.status, "approved"),
          ),
        );
    }
    await tx
      .update(tutorPhotos)
      .set({
        status: input.decision === "approve" ? "approved" : "rejected",
        reviewedByUserId: input.adminUserId,
        reviewedAt: new Date(),
      })
      .where(eq(tutorPhotos.id, photo.id));
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: input.decision === "approve" ? "photo.approved" : "photo.rejected",
      entityType: "tutor_profile",
      entityId: photo.tutorProfileId,
    });
    return true;
  });
}

/** Removes every photo of a tutor: their own choice, or part of deleting the account. */
export async function deleteTutorPhotos(executor: Executor, tutorProfileId: string): Promise<void> {
  await executor.delete(tutorPhotos).where(eq(tutorPhotos.tutorProfileId, tutorProfileId));
}

/** What the tutor sees on their profile page: the public photo and the one in review, if any. */
export async function getOwnPhotos(tutorProfileId: string) {
  const rows = await db
    .select({ id: tutorPhotos.id, status: tutorPhotos.status })
    .from(tutorPhotos)
    .where(eq(tutorPhotos.tutorProfileId, tutorProfileId));
  return {
    approved: rows.find((row) => row.status === "approved") ?? null,
    inReview: rows.find((row) => row.status !== "approved") ?? null,
  };
}

export async function listPendingPhotos() {
  return db
    .select({
      id: tutorPhotos.id,
      tutorProfileId: tutorPhotos.tutorProfileId,
      tutorName: users.fullName,
      createdAt: tutorPhotos.createdAt,
    })
    .from(tutorPhotos)
    .innerJoin(tutorProfiles, eq(tutorProfiles.id, tutorPhotos.tutorProfileId))
    .innerJoin(users, eq(users.id, tutorProfiles.userId))
    .where(eq(tutorPhotos.status, "pending"))
    .orderBy(asc(tutorPhotos.createdAt));
}

/**
 * The image bytes, if this viewer may see them: anyone for an approved photo, only the tutor
 * and the agency's staff for one that is not.
 */
export async function loadPhoto(
  photoId: string,
  viewer: { role: string; tutorProfileId: string | null } | null,
): Promise<{ image: Buffer; isPublic: boolean } | null> {
  const [photo] = await db
    .select({
      image: tutorPhotos.image,
      status: tutorPhotos.status,
      tutorProfileId: tutorPhotos.tutorProfileId,
    })
    .from(tutorPhotos)
    .where(eq(tutorPhotos.id, photoId))
    .limit(1);
  if (!photo) return null;
  if (photo.status === "approved") return { image: photo.image, isPublic: true };
  const allowed = viewer?.role === "admin" || viewer?.tutorProfileId === photo.tutorProfileId;
  return allowed ? { image: photo.image, isPublic: false } : null;
}
