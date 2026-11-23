import { lt } from "drizzle-orm";
import { policy } from "@/config/policy";
import { db } from "@/server/db/client";
import { siteEvents } from "@/server/db/schema";
import type { SiteEventRow } from "./normalize";

export async function recordSiteEvents(rows: readonly SiteEventRow[]): Promise<void> {
  if (rows.length === 0) return;
  await db.insert(siteEvents).values([...rows]);
}

export async function deleteExpiredSiteEvents(now: Date): Promise<void> {
  const oldest = new Date(now);
  oldest.setUTCMonth(oldest.getUTCMonth() - policy.insights.retentionMonths);
  await db.delete(siteEvents).where(lt(siteEvents.createdAt, oldest));
}
