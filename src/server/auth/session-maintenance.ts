import { lt } from "drizzle-orm";
import { db } from "@/server/db/client";
import { sessions } from "@/server/db/schema";

/** Kept apart from session.ts, which needs request cookies and cannot load in the worker. */
export async function deleteExpiredSessions(now: Date): Promise<void> {
  await db.delete(sessions).where(lt(sessions.expiresAt, now));
}
