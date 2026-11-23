import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { guardians, studentProfiles, users } from "./accounts";
import { createdAt, id, timestamptz, updatedAt } from "./columns";
import {
  lessonFormat,
  lessonStatus,
  paymentMethod,
  requestFormat,
  requestGoal,
  requestStatus,
  reviewStatus,
} from "./enums";
import { promoCodes } from "./promo";
import { subjects, tutorProfiles } from "./tutors";

export const requests = pgTable(
  "requests",
  {
    id: id(),
    /** Set when the requester was signed in, or once they register with the same email. */
    guardianId: uuid("guardian_id").references(() => guardians.id, { onDelete: "set null" }),
    contactName: text("contact_name").notNull(),
    contactEmail: text("contact_email").notNull(),
    contactPhone: text("contact_phone").notNull(),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    level: smallint("level").notNull(),
    goal: requestGoal("goal").notNull(),
    format: requestFormat("format").notNull(),
    city: text("city"),
    scheduleSlots: text("schedule_slots").array().notNull(),
    message: text("message"),
    status: requestStatus("status").notNull().default("new"),
    matchedTutorProfileId: uuid("matched_tutor_profile_id").references(() => tutorProfiles.id, {
      onDelete: "set null",
    }),
    adminNote: text("admin_note"),
    privacyConsentAt: timestamptz("privacy_consent_at").notNull(),
    matchedAt: timestamptz("matched_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("requests_status_created_idx").on(table.status, table.createdAt),
    index("requests_contact_email_idx").on(table.contactEmail),
    check("requests_level_range", sql`${table.level} BETWEEN 1 AND 13`),
    check("requests_has_slots", sql`cardinality(${table.scheduleSlots}) > 0`),
    check(
      "requests_matched_has_tutor",
      sql`${table.status} <> 'matched' OR ${table.matchedTutorProfileId} IS NOT NULL`,
    ),
  ],
);

/** Lessons booked together for the same weekday and time on consecutive weeks. */
export const lessonSeries = pgTable(
  "lesson_series",
  {
    id: id(),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "restrict" }),
    weeks: smallint("weeks").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    index("lesson_series_guardian_idx").on(table.guardianId),
    check("lesson_series_weeks_range", sql`${table.weeks} BETWEEN 2 AND 12`),
  ],
);

export const lessons = pgTable(
  "lessons",
  {
    id: id(),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "restrict" }),
    studentProfileId: uuid("student_profile_id")
      .notNull()
      .references(() => studentProfiles.id, { onDelete: "restrict" }),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "restrict" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    requestId: uuid("request_id").references(() => requests.id, { onDelete: "set null" }),
    seriesId: uuid("series_id").references(() => lessonSeries.id, { onDelete: "set null" }),
    startsAt: timestamptz("starts_at").notNull(),
    endsAt: timestamptz("ends_at").notNull(),
    format: lessonFormat("format").notNull(),
    status: lessonStatus("status").notNull().default("requested"),
    paymentMethod: paymentMethod("payment_method").notNull(),
    /** The list price. The tutor's payout is worked out from this, whatever the discount. */
    priceCents: integer("price_cents").notNull(),
    /** Taken off the list price for the family; the agency bears it. */
    discountCents: integer("discount_cents").notNull().default(0),
    discountSource: text("discount_source").$type<"welcome" | "promo">(),
    promoCodeId: uuid("promo_code_id").references(() => promoCodes.id, { onDelete: "set null" }),
    tutorPayoutCents: integer("tutor_payout_cents").notNull(),
    /** Amount kept after a cancellation; zero when the cancellation was free. */
    cancellationFeeCents: integer("cancellation_fee_cents").notNull().default(0),
    holdExpiresAt: timestamptz("hold_expires_at"),
    cancelledAt: timestamptz("cancelled_at"),
    cancellationReason: text("cancellation_reason"),
    completedAt: timestamptz("completed_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("lessons_tutor_starts_idx").on(table.tutorProfileId, table.startsAt),
    index("lessons_guardian_starts_idx").on(table.guardianId, table.startsAt),
    index("lessons_student_starts_idx").on(table.studentProfileId, table.startsAt),
    index("lessons_status_starts_idx").on(table.status, table.startsAt),
    index("lessons_promo_code_idx").on(table.promoCodeId),
    index("lessons_series_idx").on(table.seriesId),
    check("lessons_time_order", sql`${table.endsAt} > ${table.startsAt}`),
    check(
      "lessons_discount_valid",
      sql`${table.discountCents} BETWEEN 0 AND ${table.priceCents} AND (${table.discountCents} = 0) = (${table.discountSource} IS NULL) AND (${table.discountSource} IS NULL OR ${table.discountSource} IN ('welcome', 'promo'))`,
    ),
    check(
      "lessons_amounts_valid",
      sql`${table.priceCents} > 0 AND ${table.tutorPayoutCents} BETWEEN 0 AND ${table.priceCents} AND ${table.cancellationFeeCents} BETWEEN 0 AND ${table.priceCents}`,
    ),
  ],
);

export const lessonNotes = pgTable(
  "lesson_notes",
  {
    id: id(),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    body: text("body").notNull(),
    homework: text("homework"),
    sharedWithFamily: boolean("shared_with_family").notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("lesson_notes_lesson_idx").on(table.lessonId),
    check("lesson_notes_body_not_blank", sql`length(btrim(${table.body})) > 0`),
  ],
);

export const reviews = pgTable(
  "reviews",
  {
    id: id(),
    lessonId: uuid("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "cascade" }),
    authorUserId: uuid("author_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    rating: smallint("rating").notNull(),
    body: text("body").notNull(),
    status: reviewStatus("status").notNull().default("pending"),
    moderatedByUserId: uuid("moderated_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    moderatedAt: timestamptz("moderated_at"),
    rejectionReason: text("rejection_reason"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("reviews_lesson_unique").on(table.lessonId),
    index("reviews_tutor_status_idx").on(table.tutorProfileId, table.status),
    check("reviews_rating_range", sql`${table.rating} BETWEEN 1 AND 5`),
    check("reviews_body_not_blank", sql`length(btrim(${table.body})) > 0`),
  ],
);
