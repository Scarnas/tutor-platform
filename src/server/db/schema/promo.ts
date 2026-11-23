import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  integer,
  pgTable,
  smallint,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { users } from "./accounts";
import { createdAt, id, timestamptz } from "./columns";

/**
 * A code that lowers the price of a lesson. How often it has been used is counted from the
 * lessons that carry it, so there is no counter here to fall out of step.
 */
export const promoCodes = pgTable(
  "promo_codes",
  {
    id: id(),
    /** Upper-case letters, digits and hyphens. Compared after upper-casing what was typed. */
    code: text("code").notNull(),
    percentOff: smallint("percent_off"),
    amountOffCents: integer("amount_off_cents"),
    validFrom: timestamptz("valid_from"),
    validUntil: timestamptz("valid_until"),
    /** Lessons the code may be used on in total. Null means no limit. */
    maxRedemptions: integer("max_redemptions"),
    perFamilyLimit: integer("per_family_limit").notNull().default(1),
    active: boolean("active").notNull().default(true),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("promo_codes_code_unique").on(table.code),
    check("promo_codes_code_format", sql`${table.code} ~ '^[A-Z0-9-]{3,32}$'`),
    check(
      "promo_codes_single_kind",
      sql`num_nonnulls(${table.percentOff}, ${table.amountOffCents}) = 1`,
    ),
    check(
      "promo_codes_values_valid",
      sql`(${table.percentOff} IS NULL OR ${table.percentOff} BETWEEN 1 AND 100) AND (${table.amountOffCents} IS NULL OR ${table.amountOffCents} > 0)`,
    ),
    check(
      "promo_codes_limits_positive",
      sql`(${table.maxRedemptions} IS NULL OR ${table.maxRedemptions} > 0) AND ${table.perFamilyLimit} > 0`,
    ),
  ],
);
