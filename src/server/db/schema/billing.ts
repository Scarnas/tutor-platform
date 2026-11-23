import { sql } from "drizzle-orm";
import { check, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { guardians, users } from "./accounts";
import { createdAt, id, timestamptz } from "./columns";
import { creditReason, packageStatus, paymentProvider, paymentStatus, refundStatus } from "./enums";
import { lessons, lessonSeries } from "./lessons";

export const packages = pgTable(
  "packages",
  {
    id: id(),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    offerKey: text("offer_key").notNull(),
    /**
     * Set when the package is the card payment for a lesson series: once paid, its credit is
     * spent on those lessons straight away.
     */
    seriesId: uuid("series_id").references(() => lessonSeries.id, { onDelete: "set null" }),
    priceCents: integer("price_cents").notNull(),
    creditCents: integer("credit_cents").notNull(),
    status: packageStatus("status").notNull().default("pending"),
    activatedAt: timestamptz("activated_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("packages_guardian_idx").on(table.guardianId),
    uniqueIndex("packages_series_unique").on(table.seriesId),
    check("packages_amounts_positive", sql`${table.priceCents} > 0 AND ${table.creditCents} > 0`),
  ],
);

/** Append-only ledger. A guardian's balance is the sum of their rows. */
export const packageCredits = pgTable(
  "package_credits",
  {
    id: id(),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    packageId: uuid("package_id").references(() => packages.id, { onDelete: "restrict" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "restrict" }),
    deltaCents: integer("delta_cents").notNull(),
    reason: creditReason("reason").notNull(),
    note: text("note"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    index("package_credits_guardian_idx").on(table.guardianId, table.createdAt),
    check("package_credits_delta_nonzero", sql`${table.deltaCents} <> 0`),
    uniqueIndex("package_credits_purchase_once")
      .on(table.packageId)
      .where(sql`${table.reason} = 'package_purchase'`),
  ],
);

export const payments = pgTable(
  "payments",
  {
    id: id(),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    lessonId: uuid("lesson_id").references(() => lessons.id, { onDelete: "restrict" }),
    packageId: uuid("package_id").references(() => packages.id, { onDelete: "restrict" }),
    provider: paymentProvider("provider").notNull(),
    providerSessionId: text("provider_session_id"),
    providerPaymentId: text("provider_payment_id"),
    amountCents: integer("amount_cents").notNull(),
    refundedCents: integer("refunded_cents").notNull().default(0),
    currency: text("currency").notNull().default("EUR"),
    status: paymentStatus("status").notNull().default("pending"),
    invoiceNumber: text("invoice_number"),
    paidAt: timestamptz("paid_at"),
    createdAt: createdAt(),
  },
  (table) => [
    index("payments_guardian_idx").on(table.guardianId, table.createdAt),
    index("payments_lesson_idx").on(table.lessonId),
    uniqueIndex("payments_provider_session_unique").on(table.provider, table.providerSessionId),
    uniqueIndex("payments_invoice_number_unique").on(table.invoiceNumber),
    check("payments_amount_positive", sql`${table.amountCents} > 0`),
    check(
      "payments_refunded_within_amount",
      sql`${table.refundedCents} BETWEEN 0 AND ${table.amountCents}`,
    ),
    check("payments_currency_eur", sql`${table.currency} = 'EUR'`),
    check("payments_single_subject", sql`num_nonnulls(${table.lessonId}, ${table.packageId}) = 1`),
  ],
);

export const refunds = pgTable(
  "refunds",
  {
    id: id(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id, { onDelete: "restrict" }),
    amountCents: integer("amount_cents").notNull(),
    reason: text("reason").notNull(),
    providerRefundId: text("provider_refund_id"),
    status: refundStatus("status").notNull().default("pending"),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    index("refunds_payment_idx").on(table.paymentId),
    check("refunds_amount_positive", sql`${table.amountCents} > 0`),
  ],
);

/** Idempotency record: a provider event id is processed at most once. */
export const webhookEvents = pgTable(
  "webhook_events",
  {
    id: id(),
    provider: paymentProvider("provider").notNull(),
    eventId: text("event_id").notNull(),
    type: text("type").notNull(),
    receivedAt: timestamptz("received_at").notNull().defaultNow(),
  },
  (table) => [uniqueIndex("webhook_events_unique").on(table.provider, table.eventId)],
);
