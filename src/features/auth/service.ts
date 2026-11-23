import { and, eq, isNull } from "drizzle-orm";
import { policy } from "@/config/policy";
import { hashPassword, verifyAgainstDecoy, verifyPassword } from "@/server/auth/password";
import { consumeAuthToken, issueAuthToken } from "@/server/auth/tokens";
import type { Role } from "@/server/authz/policy";
import { db, type Executor } from "@/server/db/client";
import { consents, guardians, requests, sessions, users } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";

const HOUR_MINUTES = 60;

/** Issues a verification token and queues the email carrying it. */
export async function queueVerificationEmail(
  executor: Executor,
  user: { id: string; email: string; fullName: string },
): Promise<string | null> {
  const token = await issueAuthToken(executor, {
    userId: user.id,
    kind: "email_verification",
    ttlMinutes: policy.auth.emailVerificationHours * HOUR_MINUTES,
  });
  return queueEmail(executor, {
    template: "verify_email",
    to: user.email,
    userId: user.id,
    props: {
      name: user.fullName,
      url: absoluteUrl({ pathname: "/verify-email", query: { token } }),
    },
  });
}

/**
 * Registers a guardian. When the email is already taken nothing is created and nothing is
 * revealed: the caller shows the same "check your inbox" screen either way.
 */
export async function registerGuardian(input: {
  fullName: string;
  email: string;
  phone: string | null;
  password: string;
}): Promise<{ emailEventId: string | null }> {
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [user] = await tx
      .insert(users)
      .values({
        email: input.email,
        passwordHash,
        role: "guardian",
        fullName: input.fullName,
        phone: input.phone,
      })
      .onConflictDoNothing({ target: users.email })
      .returning({ id: users.id, email: users.email, fullName: users.fullName });
    if (!user) return { emailEventId: null };

    await tx.insert(guardians).values({ userId: user.id });
    await tx.insert(consents).values(
      (["terms", "privacy"] as const).map((kind) => ({
        userId: user.id,
        kind,
        documentVersion: policy.consent.documentVersion,
      })),
    );
    return { emailEventId: await queueVerificationEmail(tx, user) };
  });
}

export type LoginResult =
  | { status: "ok"; userId: string; role: Role }
  | { status: "invalid" }
  | { status: "unverified"; emailEventId: string | null };

export async function authenticateWithPassword(
  email: string,
  password: string,
): Promise<LoginResult> {
  const [user] = await db
    .select({
      id: users.id,
      email: users.email,
      fullName: users.fullName,
      role: users.role,
      passwordHash: users.passwordHash,
      emailVerifiedAt: users.emailVerifiedAt,
    })
    .from(users)
    .where(and(eq(users.email, email), eq(users.status, "active")))
    .limit(1);

  if (!user?.passwordHash) {
    await verifyAgainstDecoy(password);
    return { status: "invalid" };
  }
  if (!(await verifyPassword(user.passwordHash, password))) return { status: "invalid" };
  if (!user.emailVerifiedAt) {
    return { status: "unverified", emailEventId: await queueVerificationEmail(db, user) };
  }
  return { status: "ok", userId: user.id, role: user.role };
}

/** Confirms an email address and attaches earlier requests made with it to the new account. */
export async function verifyEmail(token: string): Promise<{ userId: string; role: Role } | null> {
  return db.transaction(async (tx) => {
    const consumed = await consumeAuthToken(tx, { token, kind: "email_verification" });
    if (!consumed) return null;

    const [user] = await tx
      .update(users)
      .set({ emailVerifiedAt: new Date() })
      .where(and(eq(users.id, consumed.userId), eq(users.status, "active")))
      .returning({ id: users.id, role: users.role, email: users.email });
    if (!user) return null;

    if (user.role === "guardian") {
      const [guardian] = await tx
        .select({ id: guardians.id })
        .from(guardians)
        .where(eq(guardians.userId, user.id))
        .limit(1);
      if (guardian) {
        await tx
          .update(requests)
          .set({ guardianId: guardian.id })
          .where(and(eq(requests.contactEmail, user.email), isNull(requests.guardianId)));
      }
    }
    return { userId: user.id, role: user.role };
  });
}

/** Queues a reset link if the account exists. The caller responds identically either way. */
export async function requestPasswordReset(email: string): Promise<string | null> {
  const [user] = await db
    .select({ id: users.id, email: users.email, fullName: users.fullName })
    .from(users)
    .where(and(eq(users.email, email), eq(users.status, "active")))
    .limit(1);
  if (!user) return null;

  return db.transaction(async (tx) => {
    const token = await issueAuthToken(tx, {
      userId: user.id,
      kind: "password_reset",
      ttlMinutes: policy.auth.passwordResetMinutes,
    });
    return queueEmail(tx, {
      template: "password_reset",
      to: user.email,
      userId: user.id,
      props: {
        name: user.fullName,
        url: absoluteUrl({ pathname: "/reset-password", query: { token } }),
      },
    });
  });
}

/**
 * Sets a new password from a single-use token. Used for password resets and for student
 * invitations. Following the emailed link proves the address, so it is marked verified, and
 * every existing session is ended.
 */
export async function setPasswordWithToken(input: {
  token: string;
  kind: "password_reset" | "student_invite";
  password: string;
  now?: Date;
}): Promise<{ userId: string; role: Role } | null> {
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const now = input.now ?? new Date();
    const consumed = await consumeAuthToken(tx, { token: input.token, kind: input.kind, now });
    if (!consumed) return null;

    const [user] = await tx
      .update(users)
      .set({ passwordHash, emailVerifiedAt: now })
      .where(and(eq(users.id, consumed.userId), eq(users.status, "active")))
      .returning({ id: users.id, role: users.role });
    if (!user) return null;

    await tx.delete(sessions).where(eq(sessions.userId, user.id));
    return { userId: user.id, role: user.role };
  });
}
