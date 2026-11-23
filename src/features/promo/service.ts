import { and, count, desc, eq, notInArray, sql } from "drizzle-orm";
import type { PromoTerms } from "@/domain/discounts";
import { err, ok, type Result } from "@/domain/result";
import { recordAudit } from "@/server/audit";
import { db, type Executor } from "@/server/db/client";
import { isUniqueViolation } from "@/server/db/errors";
import { lessons, promoCodes } from "@/server/db/schema";

/** A lesson that did not go ahead gives its use of a code back. */
const NOT_REDEEMED = [
  "cancelled_by_guardian",
  "cancelled_by_tutor",
  "cancelled_by_admin",
  "expired",
] as const;

export const PROMO_CODE_PATTERN = /^[A-Z0-9-]{3,32}$/;

/** What people type is compared in upper case, without surrounding spaces. */
export function normalizePromoCode(input: string): string {
  return input.trim().toUpperCase();
}

export type UsablePromo = PromoTerms & { id: string; code: string };

/**
 * The code, if this family may use it on a lesson booked now. Inside a booking transaction
 * the row is locked, so two bookings cannot both take the last use.
 */
export async function findUsablePromo(
  executor: Executor,
  input: { code: string; guardianId: string; now: Date; lock?: boolean },
): Promise<UsablePromo | null> {
  const code = normalizePromoCode(input.code);
  if (!PROMO_CODE_PATTERN.test(code)) return null;
  const query = executor.select().from(promoCodes).where(eq(promoCodes.code, code)).limit(1);
  const [promo] = await (input.lock ? query.for("update") : query);
  if (!promo || !promo.active) return null;
  if (promo.validFrom && input.now < promo.validFrom) return null;
  if (promo.validUntil && input.now >= promo.validUntil) return null;

  const redeemed = and(
    eq(lessons.promoCodeId, promo.id),
    notInArray(lessons.status, [...NOT_REDEEMED]),
  );
  const [uses] = await executor
    .select({
      total: count(),
      byFamily: sql<number>`count(*) FILTER (WHERE ${lessons.guardianId} = ${input.guardianId})::int`,
    })
    .from(lessons)
    .where(redeemed);
  if (promo.maxRedemptions !== null && (uses?.total ?? 0) >= promo.maxRedemptions) return null;
  if ((uses?.byFamily ?? 0) >= promo.perFamilyLimit) return null;

  return {
    id: promo.id,
    code: promo.code,
    percentOff: promo.percentOff,
    amountOffCents: promo.amountOffCents,
  };
}

/** Every code with how often it has been used and what it has cost so far. */
export async function listPromoCodes() {
  return db
    .select({
      id: promoCodes.id,
      code: promoCodes.code,
      percentOff: promoCodes.percentOff,
      amountOffCents: promoCodes.amountOffCents,
      validFrom: promoCodes.validFrom,
      validUntil: promoCodes.validUntil,
      maxRedemptions: promoCodes.maxRedemptions,
      perFamilyLimit: promoCodes.perFamilyLimit,
      active: promoCodes.active,
      createdAt: promoCodes.createdAt,
      redemptions: sql<number>`count(${lessons.id})::int`,
      discountGivenCents: sql<number>`coalesce(sum(${lessons.discountCents}), 0)::int`,
    })
    .from(promoCodes)
    .leftJoin(
      lessons,
      and(eq(lessons.promoCodeId, promoCodes.id), notInArray(lessons.status, [...NOT_REDEEMED])),
    )
    .groupBy(promoCodes.id)
    .orderBy(desc(promoCodes.createdAt));
}

export type NewPromoCode = PromoTerms & {
  code: string;
  validUntil: Date | null;
  maxRedemptions: number | null;
  perFamilyLimit: number;
  adminUserId: string;
};

export async function createPromoCode(
  input: NewPromoCode,
): Promise<Result<{ id: string }, "code_taken">> {
  const { adminUserId, ...values } = input;
  try {
    return await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(promoCodes)
        .values({ ...values, code: normalizePromoCode(values.code), createdByUserId: adminUserId })
        .returning({ id: promoCodes.id });
      if (!created) throw new Error("Promo code insert returned no row");
      await recordAudit(tx, {
        actorUserId: adminUserId,
        action: "promo.created",
        entityType: "promo_code",
        entityId: created.id,
        metadata: { percentOff: values.percentOff, amountOffCents: values.amountOffCents },
      });
      return ok(created);
    });
  } catch (error) {
    if (isUniqueViolation(error)) return err("code_taken");
    throw error;
  }
}

/** A switched-off code stops working at once; lessons already booked with it keep their price. */
export async function setPromoCodeActive(input: {
  promoCodeId: string;
  active: boolean;
  adminUserId: string;
}): Promise<boolean> {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(promoCodes)
      .set({ active: input.active })
      .where(and(eq(promoCodes.id, input.promoCodeId), eq(promoCodes.active, !input.active)))
      .returning({ id: promoCodes.id });
    if (updated.length === 0) return false;
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: input.active ? "promo.activated" : "promo.deactivated",
      entityType: "promo_code",
      entityId: input.promoCodeId,
    });
    return true;
  });
}
