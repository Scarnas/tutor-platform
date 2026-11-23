import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { createdAt, id, timestamptz, updatedAt } from "./columns";
import { authTokenKind, consentKind, userRole, userStatus } from "./enums";

export const users = pgTable(
  "users",
  {
    id: id(),
    email: text("email").notNull(),
    passwordHash: text("password_hash"),
    role: userRole("role").notNull(),
    status: userStatus("status").notNull().default("active"),
    fullName: text("full_name").notNull(),
    phone: text("phone"),
    locale: text("locale").notNull().default("lt"),
    emailVerifiedAt: timestamptz("email_verified_at"),
    deletedAt: timestamptz("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex("users_email_unique").on(table.email),
    check("users_email_lowercase", sql`${table.email} = lower(${table.email})`),
    check(
      "users_phone_format",
      sql`${table.phone} IS NULL OR ${table.phone} ~ '^\\+[1-9][0-9]{7,14}$'`,
    ),
    index("users_role_idx").on(table.role),
  ],
);

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("sessions_token_hash_unique").on(table.tokenHash),
    index("sessions_user_idx").on(table.userId),
  ],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    kind: authTokenKind("kind").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: timestamptz("expires_at").notNull(),
    consumedAt: timestamptz("consumed_at"),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("auth_tokens_token_hash_unique").on(table.tokenHash),
    index("auth_tokens_user_kind_idx").on(table.userId, table.kind),
  ],
);

export const guardians = pgTable(
  "guardians",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** The agency can withdraw the first-lessons offer from a family that abuses it. */
    welcomeOfferEnabled: boolean("welcome_offer_enabled").notNull().default(true),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex("guardians_user_unique").on(table.userId)],
);

export const studentProfiles = pgTable(
  "student_profiles",
  {
    id: id(),
    guardianId: uuid("guardian_id")
      .notNull()
      .references(() => guardians.id, { onDelete: "cascade" }),
    /** Set only when a student aged 16+ has accepted an invitation to their own login. */
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    firstName: text("first_name").notNull(),
    level: smallint("level").notNull(),
    birthYear: smallint("birth_year").notNull(),
    learningNotes: text("learning_notes"),
    archivedAt: timestamptz("archived_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("student_profiles_guardian_idx").on(table.guardianId),
    uniqueIndex("student_profiles_user_unique").on(table.userId),
    check("student_profiles_level_range", sql`${table.level} BETWEEN 1 AND 13`),
    check("student_profiles_birth_year_range", sql`${table.birthYear} BETWEEN 1920 AND 2100`),
  ],
);

export const consents = pgTable(
  "consents",
  {
    id: id(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    studentProfileId: uuid("student_profile_id").references(() => studentProfiles.id, {
      onDelete: "cascade",
    }),
    kind: consentKind("kind").notNull(),
    documentVersion: text("document_version").notNull(),
    grantedAt: timestamptz("granted_at").notNull().defaultNow(),
    revokedAt: timestamptz("revoked_at"),
  },
  (table) => [
    index("consents_user_idx").on(table.userId),
    check(
      "consents_minor_requires_student",
      sql`${table.kind} <> 'guardian_for_minor' OR ${table.studentProfileId} IS NOT NULL`,
    ),
  ],
);
