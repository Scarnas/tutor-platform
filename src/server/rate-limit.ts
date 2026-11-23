import { createHash } from "node:crypto";
import { lt, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { rateLimits } from "@/server/db/schema";

export type RateLimitRule = { limit: number; windowSeconds: number };

export const rateLimitRules = {
  login: { limit: 8, windowSeconds: 15 * 60 },
  register: { limit: 5, windowSeconds: 60 * 60 },
  passwordReset: { limit: 5, windowSeconds: 60 * 60 },
  publicForm: { limit: 6, windowSeconds: 60 * 60 },
  resendVerification: { limit: 3, windowSeconds: 15 * 60 },
  /** Promo code lookups per account, so codes cannot be found by guessing. */
  promoCode: { limit: 20, windowSeconds: 60 * 60 },
  /** Batches of site events. Generous, because a school or office shares one address. */
  siteEvent: { limit: 600, windowSeconds: 10 * 60 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitScope = keyof typeof rateLimitRules;

/** Identifiers (IP addresses, emails) are hashed before they are stored as a key. */
export function rateLimitKey(scope: RateLimitScope, identifier: string): string {
  const digest = createHash("sha256").update(identifier).digest("hex").slice(0, 32);
  return `${scope}:${digest}`;
}

/**
 * Counts one attempt in a fixed window and reports whether it is within the limit.
 * The counter is a single atomic upsert, so it holds across several app instances.
 */
export async function consumeRateLimit(
  scope: RateLimitScope,
  identifier: string,
  now: Date = new Date(),
): Promise<boolean> {
  const rule: RateLimitRule = rateLimitRules[scope];
  const windowMs = rule.windowSeconds * 1000;
  const windowStart = new Date(Math.floor(now.getTime() / windowMs) * windowMs);

  const [row] = await db
    .insert(rateLimits)
    .values({ key: rateLimitKey(scope, identifier), windowStart, count: 1 })
    .onConflictDoUpdate({
      target: [rateLimits.key, rateLimits.windowStart],
      set: { count: sql`${rateLimits.count} + 1` },
    })
    .returning({ count: rateLimits.count });

  return (row?.count ?? 1) <= rule.limit;
}

export async function deleteExpiredRateLimits(now: Date): Promise<void> {
  const oldest = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  await db.delete(rateLimits).where(lt(rateLimits.windowStart, oldest));
}
