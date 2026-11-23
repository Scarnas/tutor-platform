import { and, eq, sql } from "drizzle-orm";
import { policy } from "@/config/policy";
import { queueBookingConfirmed } from "@/features/lessons/notifications";
import { confirmSeriesLessons } from "@/features/lessons/series";
import { db, type Transaction } from "@/server/db/client";
import { isExclusionViolation } from "@/server/db/errors";
import {
  guardians,
  lessons,
  packages,
  payments,
  refunds,
  users,
  webhookEvents,
} from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments";
import type { CheckoutRequest, PaymentEvent } from "@/server/payments/provider";
import { absoluteUrl } from "@/server/urls";
import { addLedgerEntry } from "./ledger";

type EmailIds = (string | null)[];

/** TUT-2026-000042. The sequence never reuses a number, even if a transaction rolls back. */
async function nextInvoiceNumber(tx: Transaction, now: Date): Promise<string> {
  const [row] = await tx.execute<{ value: string }>(
    sql`SELECT nextval('invoice_number_seq') AS value`,
  );
  if (!row) throw new Error("invoice_number_seq returned no value");
  return `TUT-${now.getUTCFullYear()}-${String(row.value).padStart(6, "0")}`;
}

/**
 * Opens a hosted checkout for a pending payment and records its session id.
 * Returns null when the provider is unavailable or rejects the request; the caller then
 * releases whatever the payment was holding.
 */
export async function openCheckout(
  request: Omit<CheckoutRequest, "currency" | "successUrl" | "cancelUrl"> & { cancelUrl: string },
): Promise<string | null> {
  const provider = getPaymentProvider();
  if (!provider) return null;
  try {
    const session = await provider.createCheckout({
      ...request,
      currency: policy.currency,
      successUrl: absoluteUrl({
        pathname: "/payment/return",
        query: { payment: request.paymentId },
      }),
    });
    await db
      .update(payments)
      .set({ providerSessionId: session.sessionId })
      .where(eq(payments.id, request.paymentId));
    return session.url;
  } catch (error) {
    logger.error("payments.checkout_failed", error, { paymentId: request.paymentId });
    await db.update(payments).set({ status: "failed" }).where(eq(payments.id, request.paymentId));
    return null;
  }
}

async function queueReceipt(
  tx: Transaction,
  payment: {
    id: string;
    guardianId: string;
    amountCents: number;
    invoiceNumber: string;
    paidAt: Date;
  },
  subject: { kind: "lesson" } | { kind: "package"; creditCents: number },
): Promise<string | null> {
  const [payer] = await tx
    .select({ id: users.id, email: users.email, name: users.fullName })
    .from(guardians)
    .innerJoin(users, eq(users.id, guardians.userId))
    .where(eq(guardians.id, payment.guardianId))
    .limit(1);
  if (!payer) return null;
  return queueEmail(tx, {
    template: "receipt",
    to: payer.email,
    userId: payer.id,
    dedupeKey: `receipt:${payment.id}`,
    props: {
      name: payer.name,
      invoiceNumber: payment.invoiceNumber,
      amountCents: payment.amountCents,
      paidAt: payment.paidAt.toISOString(),
      kind: subject.kind,
      creditCents: subject.kind === "package" ? subject.creditCents : undefined,
      url: absoluteUrl({ pathname: "/account/invoices/[id]", params: { id: payment.id } }),
    },
  });
}

/**
 * Confirms the lesson a payment was for. If the hold had already expired the lesson is
 * revived, unless the slot has since gone to someone else: the exclusion constraint then
 * rejects the update and the payment is refunded in full instead.
 */
async function confirmPaidLesson(
  tx: Transaction,
  lessonId: string,
): Promise<{ confirmed: boolean; emailEventIds: EmailIds }> {
  const [lesson] = await tx
    .select({ status: lessons.status })
    .from(lessons)
    .where(eq(lessons.id, lessonId))
    .for("update");
  if (!lesson) return { confirmed: false, emailEventIds: [] };

  if (lesson.status !== "requested" && lesson.status !== "expired") {
    return { confirmed: false, emailEventIds: [] };
  }
  try {
    await tx.transaction(async (savepoint) => {
      await savepoint
        .update(lessons)
        .set({ status: "confirmed", holdExpiresAt: null })
        .where(eq(lessons.id, lessonId));
    });
  } catch (error) {
    if (!isExclusionViolation(error)) throw error;
    return { confirmed: false, emailEventIds: [] };
  }
  return { confirmed: true, emailEventIds: await queueBookingConfirmed(tx, lessonId) };
}

export type PaymentEventOutcome = {
  status: "processed" | "duplicate" | "ignored";
  emailEventIds: EmailIds;
  /** A refund created because a paid lesson could no longer be confirmed. */
  refundId: string | null;
};

/**
 * Applies a verified provider event exactly once. The event id is recorded in the same
 * transaction as its effects, so a redelivered webhook finds the record and does nothing.
 */
export async function handlePaymentEvent(
  providerName: "stripe",
  event: PaymentEvent,
  now: Date = new Date(),
): Promise<PaymentEventOutcome> {
  return db.transaction(async (tx) => {
    const [recorded] = await tx
      .insert(webhookEvents)
      .values({
        provider: providerName,
        eventId: event.eventId,
        type: event.kind === "ignored" ? event.type : event.kind,
      })
      .onConflictDoNothing()
      .returning({ id: webhookEvents.id });
    if (!recorded) return { status: "duplicate", emailEventIds: [], refundId: null };
    if (event.kind === "ignored") return { status: "ignored", emailEventIds: [], refundId: null };

    const [payment] = await tx
      .select()
      .from(payments)
      .where(
        and(eq(payments.provider, providerName), eq(payments.providerSessionId, event.sessionId)),
      )
      .for("update");
    if (!payment) return { status: "ignored", emailEventIds: [], refundId: null };

    // Money that arrived must be accounted for even if our hold on the slot had already
    // lapsed and marked the payment expired; only a settled payment is left alone.
    const awaitingMoney = payment.status === "pending" || payment.status === "expired";
    const actionable =
      event.kind === "checkout_completed" ? awaitingMoney : payment.status === "pending";
    if (!actionable) return { status: "ignored", emailEventIds: [], refundId: null };

    if (event.kind === "checkout_expired") {
      await tx.update(payments).set({ status: "expired" }).where(eq(payments.id, payment.id));
      if (payment.lessonId) {
        await tx
          .update(lessons)
          .set({ status: "expired", holdExpiresAt: null })
          .where(and(eq(lessons.id, payment.lessonId), eq(lessons.status, "requested")));
      }
      return { status: "processed", emailEventIds: [], refundId: null };
    }

    const invoiceNumber = await nextInvoiceNumber(tx, now);
    await tx
      .update(payments)
      .set({
        status: "succeeded",
        paidAt: now,
        invoiceNumber,
        providerPaymentId: event.providerPaymentId,
      })
      .where(eq(payments.id, payment.id));
    const paid = { ...payment, invoiceNumber, paidAt: now };

    if (payment.packageId) {
      const [activated] = await tx
        .update(packages)
        .set({ status: "active", activatedAt: now })
        .where(and(eq(packages.id, payment.packageId), eq(packages.status, "pending")))
        .returning({ creditCents: packages.creditCents, seriesId: packages.seriesId });
      if (!activated) return { status: "processed", emailEventIds: [], refundId: null };
      await addLedgerEntry(tx, {
        guardianId: payment.guardianId,
        packageId: payment.packageId,
        deltaCents: activated.creditCents,
        reason: "package_purchase",
      });
      const receipt = await queueReceipt(tx, paid, {
        kind: "package",
        creditCents: activated.creditCents,
      });
      // The payment for a lesson series: the credit just added is spent on its lessons.
      const series = activated.seriesId
        ? await confirmSeriesLessons(tx, activated.seriesId)
        : { emailEventIds: [] };
      return {
        status: "processed",
        emailEventIds: [receipt, ...series.emailEventIds],
        refundId: null,
      };
    }

    if (!payment.lessonId) return { status: "processed", emailEventIds: [], refundId: null };
    const { confirmed, emailEventIds } = await confirmPaidLesson(tx, payment.lessonId);
    if (confirmed) {
      const receipt = await queueReceipt(tx, paid, { kind: "lesson" });
      return { status: "processed", emailEventIds: [...emailEventIds, receipt], refundId: null };
    }

    const [refund] = await tx
      .insert(refunds)
      .values({
        paymentId: payment.id,
        amountCents: payment.amountCents,
        reason: "slot_no_longer_available",
      })
      .returning({ id: refunds.id });
    return { status: "processed", emailEventIds: [], refundId: refund?.id ?? null };
  });
}

/**
 * Sends a pending refund to the provider and records the result. The refund row id doubles as
 * the provider idempotency key, so calling this twice refunds once. Manual payments have no
 * provider: the row is completed and the agency returns the money by bank transfer.
 */
export async function executeRefund(refundId: string): Promise<"succeeded" | "failed" | "skipped"> {
  const [row] = await db
    .select({ refund: refunds, payment: payments })
    .from(refunds)
    .innerJoin(payments, eq(payments.id, refunds.paymentId))
    .where(eq(refunds.id, refundId))
    .limit(1);
  if (!row || row.refund.status !== "pending") return "skipped";
  const { refund, payment } = row;

  let providerRefundId: string | null = null;
  if (payment.provider === "stripe") {
    const provider = getPaymentProvider();
    if (!provider || !payment.providerPaymentId) {
      await db.update(refunds).set({ status: "failed" }).where(eq(refunds.id, refundId));
      logger.warn("payments.refund_unavailable", { refundId });
      return "failed";
    }
    try {
      const result = await provider.refund({
        providerPaymentId: payment.providerPaymentId,
        amountCents: refund.amountCents,
        idempotencyKey: `refund:${refund.id}`,
      });
      providerRefundId = result.refundId;
    } catch (error) {
      await db.update(refunds).set({ status: "failed" }).where(eq(refunds.id, refundId));
      logger.error("payments.refund_failed", error, { refundId });
      return "failed";
    }
  }

  await db.transaction(async (tx) => {
    await tx
      .update(refunds)
      .set({ status: "succeeded", providerRefundId })
      .where(eq(refunds.id, refundId));
    const refundedCents = payment.refundedCents + refund.amountCents;
    await tx
      .update(payments)
      .set({
        refundedCents,
        status: refundedCents >= payment.amountCents ? "refunded" : "partially_refunded",
      })
      .where(eq(payments.id, payment.id));
  });
  return "succeeded";
}
