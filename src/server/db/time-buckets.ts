import { sql, type SQL } from "drizzle-orm";
import type { AnyPgColumn } from "drizzle-orm/pg-core";
import { policy } from "@/config/policy";

if (!/^[A-Za-z]+(\/[A-Za-z_]+)+$/.test(policy.timeZone)) {
  throw new Error(`policy.timeZone is not a valid IANA zone name: ${policy.timeZone}`);
}

/**
 * The zone as a SQL literal. It must be a literal, not a bound parameter: PostgreSQL only
 * accepts a GROUP BY expression that is textually identical to the selected one. The value is
 * a configuration constant, validated above, and never comes from user input.
 */
const zone = sql.raw(`'${policy.timeZone}'`);

/**
 * The day a timestamp falls on, or the first day of its week or month, in the business time
 * zone, as a YYYY-MM-DD string. Use the same expression in SELECT, GROUP BY and ORDER BY.
 */
export function localBucket(unit: "day" | "week" | "month", column: AnyPgColumn): SQL<string> {
  return sql<string>`to_char(date_trunc(${sql.raw(`'${unit}'`)}, ${column} AT TIME ZONE ${zone}), 'YYYY-MM-DD')`;
}

/** Noon UTC on a bucket's first day: an instant that formats as that date in any EU zone. */
export function bucketDate(bucket: string): Date {
  return new Date(`${bucket}T12:00:00Z`);
}
