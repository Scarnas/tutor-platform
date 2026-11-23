import "server-only";
import { and, eq, gt } from "drizzle-orm";
import { cookies } from "next/headers";
import { cache } from "react";
import { useSecureCookies } from "@/config/env";
import { policy } from "@/config/policy";
import type { Actor } from "@/server/authz/policy";
import { db } from "@/server/db/client";
import { guardians, sessions, studentProfiles, tutorProfiles, users } from "@/server/db/schema";
import { generateToken, hashToken } from "./tokens";

const COOKIE_NAME = "tutorbase_session";
const SESSION_MS = policy.auth.sessionDays * 24 * 60 * 60 * 1000;

export type SessionUser = Actor & { email: string; fullName: string };

/** Creates a server-side session and sets its cookie. Only the token hash is stored. */
export async function createSession(userId: string): Promise<void> {
  const { token, tokenHash } = generateToken();
  const expiresAt = new Date(Date.now() + SESSION_MS);
  await db.insert(sessions).values({ userId, tokenHash, expiresAt });
  (await cookies()).set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: useSecureCookies,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(COOKIE_NAME)?.value;
  if (token) await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
  store.delete(COOKIE_NAME);
}

/** Signs a user out everywhere, for example after a password change or account deletion. */
export async function revokeAllSessions(userId: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.userId, userId));
}

/** The signed-in user for this request, or null. Looked up once per request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const [row] = await db
    .select({
      userId: users.id,
      role: users.role,
      email: users.email,
      fullName: users.fullName,
      emailVerifiedAt: users.emailVerifiedAt,
      guardianId: guardians.id,
      studentProfileId: studentProfiles.id,
      tutorProfileId: tutorProfiles.id,
      tutorStatus: tutorProfiles.status,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .leftJoin(guardians, eq(guardians.userId, users.id))
    .leftJoin(studentProfiles, eq(studentProfiles.userId, users.id))
    .leftJoin(tutorProfiles, eq(tutorProfiles.userId, users.id))
    .where(
      and(
        eq(sessions.tokenHash, hashToken(token)),
        gt(sessions.expiresAt, new Date()),
        eq(users.status, "active"),
      ),
    )
    .limit(1);
  if (!row) return null;

  const { emailVerifiedAt, ...rest } = row;
  return { ...rest, emailVerified: emailVerifiedAt !== null };
});
