import { eq } from "drizzle-orm";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { deleteAccount } from "@/features/account/privacy";
import { queueCounts } from "@/features/admin/reports";
import {
  deleteTutorPhotos,
  getOwnPhotos,
  listPendingPhotos,
  loadPhoto,
  reviewTutorPhoto,
  uploadTutorPhoto,
} from "@/features/tutors/photos";
import { getPublicTutor } from "@/features/tutors/queries";
import { hashPassword } from "@/server/auth/password";
import { closeDatabase, db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { MAX_UPLOAD_BYTES, PORTRAIT_SIZE } from "@/server/images";
import { createAdmin, createTutor, NOW, resetDatabase } from "./fixtures";

beforeEach(resetDatabase);
afterAll(closeDatabase);

/** A real picture: wide, with EXIF orientation and a comment that must not survive. */
const picture = (color: string, format: "jpeg" | "png" = "jpeg") =>
  sharp({ create: { width: 900, height: 600, channels: 3, background: color } })
    .withMetadata({ orientation: 6, exif: { IFD0: { ImageDescription: "taken at home" } } })
    [format]()
    .toBuffer();

async function upload(tutorProfileId: string, color = "#3366cc") {
  const result = await uploadTutorPhoto({ tutorProfileId, file: await picture(color) });
  if (!result.ok) throw new Error(result.error);
  return result.value.id;
}

const tutorViewer = (tutorProfileId: string) => ({ role: "tutor", tutorProfileId });

describe("uploading a portrait", () => {
  it("stores a small square WebP with the metadata removed", async () => {
    const tutor = await createTutor();
    const id = await upload(tutor.tutorProfileId);
    const [row] = await db.select().from(s.tutorPhotos).where(eq(s.tutorPhotos.id, id));

    const stored = await sharp(row!.image).metadata();
    expect(stored).toMatchObject({ format: "webp", width: PORTRAIT_SIZE, height: PORTRAIT_SIZE });
    expect(stored.exif).toBeUndefined();
    expect(row).toMatchObject({ status: "pending", bytes: row!.image.byteLength });
    expect(row!.bytes).toBeLessThan(100_000);
  });

  it("refuses files that are not pictures, whatever they are called, and oversized ones", async () => {
    const tutor = await createTutor();
    const attempt = (file: Uint8Array) =>
      uploadTutorPhoto({ tutorProfileId: tutor.tutorProfileId, file });

    expect(await attempt(new TextEncoder().encode("<svg onload=alert(1)>"))).toEqual({
      ok: false,
      error: "not_an_image",
    });
    expect(await attempt(new Uint8Array(0))).toEqual({ ok: false, error: "not_an_image" });
    expect(await attempt(new Uint8Array(MAX_UPLOAD_BYTES + 1))).toEqual({
      ok: false,
      error: "too_large",
    });
    const gif = await sharp({
      create: { width: 10, height: 10, channels: 3, background: "#fff" },
    })
      .gif()
      .toBuffer();
    expect(await attempt(gif)).toEqual({ ok: false, error: "not_an_image" });
    expect(await db.select().from(s.tutorPhotos)).toHaveLength(0);
  });

  it("accepts PNG as well", async () => {
    const tutor = await createTutor();
    const result = await uploadTutorPhoto({
      tutorProfileId: tutor.tutorProfileId,
      file: await picture("#22aa66", "png"),
    });
    expect(result.ok).toBe(true);
  });
});

describe("review and visibility", () => {
  it("keeps a photo private until an admin approves it", async () => {
    const [tutor, other, admin] = await Promise.all([createTutor(), createTutor(), createAdmin()]);
    const id = await upload(tutor.tutorProfileId);

    expect(await loadPhoto(id, null)).toBeNull();
    expect(await loadPhoto(id, tutorViewer(other.tutorProfileId))).toBeNull();
    expect(await loadPhoto(id, tutorViewer(tutor.tutorProfileId))).toMatchObject({
      isPublic: false,
    });
    expect(await loadPhoto(id, { role: "admin", tutorProfileId: null })).not.toBeNull();
    expect((await getPublicTutor(tutor.slug))?.photoId).toBeNull();
    expect(await listPendingPhotos()).toMatchObject([{ id, tutorName: "Test Tutor" }]);
    expect((await queueCounts()).photos).toBe(1);

    expect(
      await reviewTutorPhoto({ photoId: id, decision: "approve", adminUserId: admin.userId }),
    ).toBe(true);
    expect(await loadPhoto(id, null)).toMatchObject({ isPublic: true });
    expect((await getPublicTutor(tutor.slug))?.photoId).toBe(id);
    expect((await queueCounts()).photos).toBe(0);
    // A decision is made once.
    expect(
      await reviewTutorPhoto({ photoId: id, decision: "reject", adminUserId: admin.userId }),
    ).toBe(false);
    const audit = await db.select({ action: s.auditLog.action }).from(s.auditLog);
    expect(audit.map((row) => row.action)).toEqual(["photo.approved"]);
  });

  it("leaves the approved photo public while a replacement is reviewed, then swaps them", async () => {
    const [tutor, admin] = await Promise.all([createTutor(), createAdmin()]);
    const first = await upload(tutor.tutorProfileId);
    await reviewTutorPhoto({ photoId: first, decision: "approve", adminUserId: admin.userId });

    const rejected = await upload(tutor.tutorProfileId, "#aa2222");
    await reviewTutorPhoto({ photoId: rejected, decision: "reject", adminUserId: admin.userId });
    expect(await getOwnPhotos(tutor.tutorProfileId)).toEqual({
      approved: { id: first, status: "approved" },
      inReview: { id: rejected, status: "rejected" },
    });
    expect(await loadPhoto(rejected, null)).toBeNull();
    expect((await getPublicTutor(tutor.slug))?.photoId).toBe(first);

    // A new upload replaces the rejected one; approving it removes the old public photo.
    const second = await upload(tutor.tutorProfileId, "#22aa66");
    expect(await db.select().from(s.tutorPhotos)).toHaveLength(2);
    await reviewTutorPhoto({ photoId: second, decision: "approve", adminUserId: admin.userId });
    expect(
      (await db.select({ id: s.tutorPhotos.id }).from(s.tutorPhotos)).map((row) => row.id),
    ).toEqual([second]);
    expect(await loadPhoto(first, null)).toBeNull();
  });

  it("is deleted when the tutor removes it or deletes the account", async () => {
    const [tutor, leaving, admin] = await Promise.all([
      createTutor(),
      createTutor(),
      createAdmin(),
    ]);
    for (const profile of [tutor, leaving]) {
      const id = await upload(profile.tutorProfileId);
      await reviewTutorPhoto({ photoId: id, decision: "approve", adminUserId: admin.userId });
    }
    await deleteTutorPhotos(db, tutor.tutorProfileId);
    expect((await getPublicTutor(tutor.slug))?.photoId).toBeNull();

    await db
      .update(s.users)
      .set({ passwordHash: await hashPassword("slaptazodis-123") })
      .where(eq(s.users.id, leaving.userId));
    expect(await deleteAccount(leaving.userId, "slaptazodis-123", NOW)).toEqual({
      ok: true,
      value: null,
    });
    expect(await db.select().from(s.tutorPhotos)).toHaveLength(0);
  });
});
