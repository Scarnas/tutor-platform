import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { createdAt, id, timestamptz, updatedAt } from "./columns";
import { exceptionKind, subjectCategory, tutorStatus } from "./enums";

export const subjects = pgTable(
  "subjects",
  {
    id: id(),
    key: text("key").notNull(),
    slug: text("slug").notNull(),
    category: subjectCategory("category").notNull(),
    sortOrder: smallint("sort_order").notNull(),
  },
  (table) => [
    uniqueIndex("subjects_key_unique").on(table.key),
    uniqueIndex("subjects_slug_unique").on(table.slug),
  ],
);

export const tutorProfiles = pgTable(
  "tutor_profiles",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    slug: text("slug").notNull(),
    status: tutorStatus("status").notNull().default("draft"),
    headline: text("headline").notNull().default(""),
    bio: text("bio").notNull().default(""),
    education: text("education").notNull().default(""),
    languages: text("languages")
      .array()
      .notNull()
      .default(sql`ARRAY['lt']::text[]`),
    offersOnline: boolean("offers_online").notNull().default(true),
    offersInPerson: boolean("offers_in_person").notNull().default(false),
    city: text("city"),
    /** Video call link for online lessons. Shown to a family only on their booked lessons. */
    meetingUrl: text("meeting_url"),
    applicationNote: text("application_note"),
    rejectionReason: text("rejection_reason"),
    /** Seeded demo rows are flagged so they can be labelled in the UI and removed in one query. */
    isDemo: boolean("is_demo").notNull().default(false),
    submittedAt: timestamptz("submitted_at"),
    approvedAt: timestamptz("approved_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("tutor_profiles_user_unique").on(table.userId),
    uniqueIndex("tutor_profiles_slug_unique").on(table.slug),
    index("tutor_profiles_status_idx").on(table.status),
    check("tutor_profiles_slug_format", sql`${table.slug} ~ '^[a-z0-9]+(-[a-z0-9]+)*$'`),
    check("tutor_profiles_has_format", sql`${table.offersOnline} OR ${table.offersInPerson}`),
    check(
      "tutor_profiles_in_person_needs_city",
      sql`NOT ${table.offersInPerson} OR ${table.city} IS NOT NULL`,
    ),
  ],
);

export const tutorSubjects = pgTable(
  "tutor_subjects",
  {
    id: id(),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "cascade" }),
    subjectId: uuid("subject_id")
      .notNull()
      .references(() => subjects.id, { onDelete: "restrict" }),
    minLevel: smallint("min_level").notNull(),
    maxLevel: smallint("max_level").notNull(),
    /** Client price for 60 minutes, in cents. */
    hourlyRateCents: integer("hourly_rate_cents").notNull(),
    examTracks: text("exam_tracks")
      .array()
      .notNull()
      .default(sql`ARRAY[]::text[]`),
  },
  (table) => [
    uniqueIndex("tutor_subjects_unique").on(table.tutorProfileId, table.subjectId),
    index("tutor_subjects_subject_idx").on(table.subjectId),
    check(
      "tutor_subjects_level_range",
      sql`${table.minLevel} BETWEEN 1 AND 13 AND ${table.maxLevel} BETWEEN 1 AND 13 AND ${table.minLevel} <= ${table.maxLevel}`,
    ),
    check("tutor_subjects_rate_positive", sql`${table.hourlyRateCents} > 0`),
    check(
      "tutor_subjects_exam_tracks_valid",
      sql`${table.examTracks} <@ ARRAY['nmpp','pupp','vbe','mbe']::text[]`,
    ),
  ],
);

export const availabilityRules = pgTable(
  "availability_rules",
  {
    id: id(),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "cascade" }),
    /** ISO weekday: 1 = Monday, 7 = Sunday. Minutes are wall-clock time in Europe/Vilnius. */
    weekday: smallint("weekday").notNull(),
    startMinute: smallint("start_minute").notNull(),
    endMinute: smallint("end_minute").notNull(),
    /** "every", or only "even" or "odd" weeks (see weekParity in domain/time). */
    weeks: text("weeks").$type<"every" | "even" | "odd">().notNull().default("every"),
  },
  (table) => [
    index("availability_rules_tutor_idx").on(table.tutorProfileId),
    check("availability_rules_weekday_range", sql`${table.weekday} BETWEEN 1 AND 7`),
    check("availability_rules_weeks_valid", sql`${table.weeks} IN ('every', 'even', 'odd')`),
    check(
      "availability_rules_minutes_range",
      sql`${table.startMinute} >= 0 AND ${table.endMinute} <= 1440 AND ${table.startMinute} < ${table.endMinute}`,
    ),
  ],
);

export const availabilityExceptions = pgTable(
  "availability_exceptions",
  {
    id: id(),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "cascade" }),
    /** Calendar date in Europe/Vilnius. */
    date: date("date", { mode: "string" }).notNull(),
    kind: exceptionKind("kind").notNull(),
    /** Both null on an `unavailable` exception means the whole day is blocked. */
    startMinute: smallint("start_minute"),
    endMinute: smallint("end_minute"),
    createdAt: createdAt(),
  },
  (table) => [
    index("availability_exceptions_tutor_date_idx").on(table.tutorProfileId, table.date),
    check(
      "availability_exceptions_minutes_range",
      sql`(${table.startMinute} IS NULL AND ${table.endMinute} IS NULL AND ${table.kind} = 'unavailable') OR (${table.startMinute} >= 0 AND ${table.endMinute} <= 1440 AND ${table.startMinute} < ${table.endMinute})`,
    ),
  ],
);

const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });

/**
 * Tutor portraits, stored as small WebP files in the database. A tutor has at most one photo
 * awaiting or past review and one approved photo; only the approved one is public.
 */
export const tutorPhotos = pgTable(
  "tutor_photos",
  {
    id: id(),
    tutorProfileId: uuid("tutor_profile_id")
      .notNull()
      .references(() => tutorProfiles.id, { onDelete: "cascade" }),
    status: text("status")
      .$type<"pending" | "approved" | "rejected">()
      .notNull()
      .default("pending"),
    image: bytea("image").notNull(),
    bytes: integer("bytes").notNull(),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamptz("reviewed_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("tutor_photos_approved_unique")
      .on(table.tutorProfileId)
      .where(sql`${table.status} = 'approved'`),
    uniqueIndex("tutor_photos_unreviewed_unique")
      .on(table.tutorProfileId)
      .where(sql`${table.status} <> 'approved'`),
    check("tutor_photos_status_valid", sql`${table.status} IN ('pending', 'approved', 'rejected')`),
  ],
);
