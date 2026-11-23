import { and, desc, eq, inArray } from "drizzle-orm";
import { env } from "@/config/env";
import { policy, type PackageOfferKey } from "@/config/policy";
import { localizedPath } from "@/content/paths";
import { err, ok, type Result } from "@/domain/result";
import { recordAudit } from "@/server/audit";
import { db } from "@/server/db/client";
import {
  guardians,
  lessons,
  packageCredits,
  packages,
  payments,
  refunds,
  subjects,
  users,
} from "@/server/db/schema";
import { getPaymentProvider } from "@/server/payments";
import { addLedgerEntry, getBalanceCents, lockGuardian } from "./ledger";
import { openCheckout } from "./payments";

export function findPackageOffer(key: string) {
  return policy.packages.find((offer) => offer.key === key) ?? null;
}

/** Starts a balance top-up: a pending package and payment, then a hosted checkout. */
export async function startPackagePurchase(input: {
  guardianId: string;
  guardianEmail: string;
  offerKey: PackageOfferKey;
  description: string;
  locale: string;
}): Promise<Result<{ checkoutUrl: string }, "card_payments_unavailable">> {
  const offer = findPackageOffer(input.offerKey);
  if (!offer || !getPaymentProvider()) return err("card_payments_unavailable");

  const paymentId = await db.transaction(async (tx) => {
    const [purchase] = await tx
      .insert(packages)
      .values({
        guardianId: input.guardianId,
        offerKey: offer.key,
        priceCents: offer.priceCents,
        creditCents: offer.creditCents,
      })
      .returning({ id: packages.id });
    if (!purchase) throw new Error("Package insert returned no row");
    const [payment] = await tx
      .insert(payments)
      .values({
        guardianId: input.guardianId,
        packageId: purchase.id,
        provider: "stripe",
        amountCents: offer.priceCents,
      })
      .returning({ id: payments.id });
    if (!payment) throw new Error("Payment insert returned no row");
    return payment.id;
  });

  const checkoutUrl = await openCheckout({
    paymentId,
    amountCents: offer.priceCents,
    description: input.description,
    customerEmail: input.guardianEmail,
    cancelUrl: `${env.APP_URL}${localizedPath("/account/balance")}`,
    locale: input.locale,
  });
  return checkoutUrl ? ok({ checkoutUrl }) : err("card_payments_unavailable");
}

export async function listLedger(guardianId: string, limit = 100) {
  return db
    .select({
      id: packageCredits.id,
      deltaCents: packageCredits.deltaCents,
      reason: packageCredits.reason,
      note: packageCredits.note,
      createdAt: packageCredits.createdAt,
    })
    .from(packageCredits)
    .where(eq(packageCredits.guardianId, guardianId))
    .orderBy(desc(packageCredits.createdAt))
    .limit(limit);
}

const paymentColumns = {
  id: payments.id,
  guardianId: payments.guardianId,
  invoiceNumber: payments.invoiceNumber,
  amountCents: payments.amountCents,
  refundedCents: payments.refundedCents,
  status: payments.status,
  provider: payments.provider,
  paidAt: payments.paidAt,
  createdAt: payments.createdAt,
  lessonId: payments.lessonId,
  packageId: payments.packageId,
  lessonStartsAt: lessons.startsAt,
  lessonStatus: lessons.status,
  subjectKey: subjects.key,
  packageCreditCents: packages.creditCents,
  /** Set when the payment was the card checkout for a lesson series. */
  packageSeriesId: packages.seriesId,
  payerName: users.fullName,
  payerEmail: users.email,
};

const paymentQuery = () =>
  db
    .select(paymentColumns)
    .from(payments)
    .innerJoin(guardians, eq(guardians.id, payments.guardianId))
    .innerJoin(users, eq(users.id, guardians.userId))
    .leftJoin(lessons, eq(lessons.id, payments.lessonId))
    .leftJoin(subjects, eq(subjects.id, lessons.subjectId))
    .leftJoin(packages, eq(packages.id, payments.packageId));

export type PaymentRecord = Awaited<ReturnType<typeof paymentQuery>>[number];

/** Payments of one guardian that money actually moved for: the ones a receipt exists for. */
export async function listReceipts(guardianId: string): Promise<PaymentRecord[]> {
  return paymentQuery()
    .where(
      and(
        eq(payments.guardianId, guardianId),
        inArray(payments.status, ["succeeded", "partially_refunded", "refunded"]),
      ),
    )
    .orderBy(desc(payments.paidAt))
    .limit(200);
}

export async function getPayment(paymentId: string): Promise<PaymentRecord | null> {
  const [payment] = await paymentQuery().where(eq(payments.id, paymentId)).limit(1);
  return payment ?? null;
}

export const ADMIN_PAYMENTS_LIMIT = 100;

export async function listRecentPayments(): Promise<PaymentRecord[]> {
  return paymentQuery().orderBy(desc(payments.createdAt)).limit(ADMIN_PAYMENTS_LIMIT);
}

/** Creates a pending refund for an admin. The caller sends it with executeRefund. */
export async function requestRefund(input: {
  paymentId: string;
  amountCents: number;
  reason: string;
  adminUserId: string;
}): Promise<Result<{ refundId: string }, "not_found" | "not_refundable" | "amount_too_high">> {
  return db.transaction(async (tx) => {
    const [payment] = await tx
      .select()
      .from(payments)
      .where(eq(payments.id, input.paymentId))
      .for("update");
    if (!payment) return err("not_found");
    if (payment.status !== "succeeded" && payment.status !== "partially_refunded") {
      return err("not_refundable");
    }
    if (input.amountCents > payment.amountCents - payment.refundedCents)
      return err("amount_too_high");

    const [refund] = await tx
      .insert(refunds)
      .values({
        paymentId: payment.id,
        amountCents: input.amountCents,
        reason: input.reason,
        createdByUserId: input.adminUserId,
      })
      .returning({ id: refunds.id });
    if (!refund) throw new Error("Refund insert returned no row");
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: "payment.refunded",
      entityType: "payment",
      entityId: payment.id,
      metadata: { amountCents: input.amountCents },
    });
    return ok({ refundId: refund.id });
  });
}

/**
 * Adds or removes balance by hand, for example after a bank transfer. The balance can never
 * be taken below zero.
 */
export async function adjustCredit(input: {
  guardianId: string;
  deltaCents: number;
  note: string;
  adminUserId: string;
}): Promise<Result<null, "not_found" | "would_go_negative">> {
  return db.transaction(async (tx) => {
    const [guardian] = await tx
      .select({ id: guardians.id })
      .from(guardians)
      .where(eq(guardians.id, input.guardianId));
    if (!guardian) return err("not_found");
    await lockGuardian(tx, input.guardianId);

    if ((await getBalanceCents(tx, input.guardianId)) + input.deltaCents < 0) {
      return err("would_go_negative");
    }

    await addLedgerEntry(tx, {
      guardianId: input.guardianId,
      deltaCents: input.deltaCents,
      reason: "admin_adjustment",
      note: input.note,
      createdByUserId: input.adminUserId,
    });
    await recordAudit(tx, {
      actorUserId: input.adminUserId,
      action: "credit.adjusted",
      entityType: "guardian",
      entityId: input.guardianId,
      metadata: { deltaCents: input.deltaCents },
    });
    return ok(null);
  });
}
