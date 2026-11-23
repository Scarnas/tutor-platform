import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, type Executor } from "@/server/db/client";
import { authTokens } from "@/server/db/schema";

export type AuthTokenKind = (typeof authTokens.kind.enumValues)[number];

/** Only the SHA-256 of a token is stored, so a database leak does not expose usable links. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function generateToken(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString("base64url");
  return { token, tokenHash: hashToken(token) };
}

/** Issues a single-use token, replacing any unused token of the same kind for that user. */
export async function issueAuthToken(
  executor: Executor,
  input: { userId: string; kind: AuthTokenKind; ttlMinutes: number; now?: Date },
): Promise<string> {
  const now = input.now ?? new Date();
  const { token, tokenHash } = generateToken();
  await executor
    .delete(authTokens)
    .where(
      and(
        eq(authTokens.userId, input.userId),
        eq(authTokens.kind, input.kind),
        isNull(authTokens.consumedAt),
      ),
    );
  await executor.insert(authTokens).values({
    userId: input.userId,
    kind: input.kind,
    tokenHash,
    expiresAt: new Date(now.getTime() + input.ttlMinutes * 60_000),
  });
  return token;
}

/**
 * Marks a token used and returns its user, or null when it is unknown, expired or already used.
 * The update is atomic, so a token cannot be redeemed twice by concurrent requests.
 */
export async function consumeAuthToken(
  executor: Executor,
  input: { token: string; kind: AuthTokenKind; now?: Date },
): Promise<{ userId: string } | null> {
  const now = input.now ?? new Date();
  const [row] = await executor
    .update(authTokens)
    .set({ consumedAt: now })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(input.token)),
        eq(authTokens.kind, input.kind),
        isNull(authTokens.consumedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .returning({ userId: authTokens.userId });
  return row ?? null;
}

/** Checks a token without using it, to decide whether to show a form at all. */
export async function isAuthTokenValid(input: {
  token: string;
  kind: AuthTokenKind;
  now?: Date;
}): Promise<boolean> {
  const now = input.now ?? new Date();
  const [row] = await db
    .select({ id: authTokens.id })
    .from(authTokens)
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(input.token)),
        eq(authTokens.kind, input.kind),
        isNull(authTokens.consumedAt),
        gt(authTokens.expiresAt, now),
      ),
    )
    .limit(1);
  return row !== undefined;
}
