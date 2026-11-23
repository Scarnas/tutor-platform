import { describe, expect, it } from "vitest";
import { can, type Actor, type Permission } from "@/server/authz/policy";

const base = {
  emailVerified: true,
  guardianId: null,
  studentProfileId: null,
  tutorProfileId: null,
  tutorStatus: null,
} as const;

const guardian: Actor = { ...base, userId: "u-g", role: "guardian", guardianId: "g-1" };
const otherGuardian: Actor = { ...base, userId: "u-g2", role: "guardian", guardianId: "g-2" };
const unverified: Actor = { ...guardian, emailVerified: false };
const student: Actor = { ...base, userId: "u-s", role: "student", studentProfileId: "s-1" };
const tutor: Actor = {
  ...base,
  userId: "u-t",
  role: "tutor",
  tutorProfileId: "t-1",
  tutorStatus: "approved",
};
const pendingTutor: Actor = { ...tutor, tutorStatus: "pending" };
const otherTutor: Actor = { ...tutor, userId: "u-t2", tutorProfileId: "t-2" };
const admin: Actor = { ...base, userId: "u-a", role: "admin" };

const lesson = { guardianId: "g-1", tutorProfileId: "t-1", studentProfileId: "s-1" };

const allowedFor = (permission: Permission, actors: Record<string, Actor | null>) =>
  Object.entries(actors)
    .filter(([, actor]) => can(actor, permission))
    .map(([name]) => name);

const everyone = {
  guardian,
  otherGuardian,
  unverified,
  student,
  tutor,
  pendingTutor,
  otherTutor,
  admin,
  anonymous: null,
};

describe("can", () => {
  it("denies everything to anonymous visitors", () => {
    const permissions: Permission[] = [
      { action: "area.guardian" },
      { action: "lesson.view", lesson },
      { action: "report.view" },
      { action: "account.export", userId: "u-g" },
    ];
    for (const permission of permissions) expect(can(null, permission)).toBe(false);
  });

  it("keeps each area to its own role", () => {
    expect(allowedFor({ action: "area.admin" }, everyone)).toEqual(["admin"]);
    expect(allowedFor({ action: "area.student" }, everyone)).toEqual(["student"]);
    expect(allowedFor({ action: "area.tutor" }, everyone)).toEqual([
      "tutor",
      "pendingTutor",
      "otherTutor",
    ]);
    expect(allowedFor({ action: "area.guardian" }, everyone)).toEqual([
      "guardian",
      "otherGuardian",
      "unverified",
    ]);
  });

  it("lets only the parties of a lesson and the admin see it", () => {
    expect(allowedFor({ action: "lesson.view", lesson }, everyone)).toEqual([
      "guardian",
      "unverified",
      "student",
      "tutor",
      "pendingTutor",
      "admin",
    ]);
  });

  it("requires a verified email to book or pay", () => {
    expect(allowedFor({ action: "lesson.book", guardianId: "g-1" }, everyone)).toEqual([
      "guardian",
    ]);
    expect(allowedFor({ action: "billing.pay", guardianId: "g-1" }, everyone)).toEqual([
      "guardian",
    ]);
  });

  it("never lets a student or another family cancel or reschedule", () => {
    expect(allowedFor({ action: "lesson.cancel", lesson }, everyone)).toEqual([
      "guardian",
      "unverified",
      "tutor",
      "admin",
    ]);
    expect(allowedFor({ action: "lesson.reschedule", lesson }, everyone)).toEqual([
      "guardian",
      "unverified",
      "admin",
    ]);
  });

  it("lets only the approved tutor of the lesson close it and write notes", () => {
    expect(allowedFor({ action: "lesson.close", lesson }, everyone)).toEqual(["tutor", "admin"]);
    expect(allowedFor({ action: "lesson_note.write", lesson }, everyone)).toEqual(["tutor"]);
  });

  it("hides private notes from the family but not from the tutor", () => {
    const shared: Permission = { action: "lesson_note.read", lesson, sharedWithFamily: true };
    const internal: Permission = { action: "lesson_note.read", lesson, sharedWithFamily: false };
    expect(allowedFor(shared, everyone)).toEqual([
      "guardian",
      "unverified",
      "student",
      "tutor",
      "pendingTutor",
      "admin",
    ]);
    expect(allowedFor(internal, everyone)).toEqual(["tutor", "pendingTutor", "admin"]);
  });

  it("scopes billing and student profiles to the owning guardian", () => {
    expect(allowedFor({ action: "billing.view", guardianId: "g-1" }, everyone)).toEqual([
      "guardian",
      "unverified",
      "admin",
    ]);
    expect(allowedFor({ action: "student_profile.manage", guardianId: "g-2" }, everyone)).toEqual([
      "otherGuardian",
      "admin",
    ]);
  });

  it("scopes availability and earnings to the tutor, not even the admin", () => {
    expect(allowedFor({ action: "availability.manage", tutorProfileId: "t-1" }, everyone)).toEqual([
      "tutor",
      "pendingTutor",
    ]);
    expect(allowedFor({ action: "tutor_earnings.view", tutorProfileId: "t-2" }, everyone)).toEqual([
      "otherTutor",
    ]);
  });

  it("allows reviews only from the family that took the lesson", () => {
    expect(allowedFor({ action: "review.create", lesson }, everyone)).toEqual([
      "guardian",
      "unverified",
      "student",
    ]);
  });

  it("reserves moderation and money movements for the admin", () => {
    const adminOnly: Permission["action"][] = [
      "tutor.moderate",
      "request.manage",
      "review.moderate",
      "payment.refund",
      "credit.adjust",
      "user.manage",
      "lesson.manage",
      "promo.manage",
      "report.view",
    ];
    for (const action of adminOnly) {
      expect(allowedFor({ action } as Permission, everyone)).toEqual(["admin"]);
    }
  });

  it("lets a person export or delete only their own account", () => {
    expect(allowedFor({ action: "account.delete", userId: "u-g" }, everyone)).toEqual([
      "guardian",
      "unverified",
    ]);
    expect(allowedFor({ action: "account.export", userId: "u-a" }, everyone)).toEqual(["admin"]);
  });
});
