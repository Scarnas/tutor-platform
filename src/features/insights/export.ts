import { and, asc, eq, gte, lt } from "drizzle-orm";
import { z } from "zod";
import type { CsvValue } from "@/lib/csv";
import { db } from "@/server/db/client";
import { lessons, requests, siteEvents, subjects } from "@/server/db/schema";

/**
 * Raw rows for analysis outside the app. Requests and lessons are exported without anything
 * that identifies a person: no names, contact details, messages or notes, only what was asked
 * for or booked and when. Ids are kept so that rows can be joined to each other.
 */
export const EXPORT_DATASETS = ["events", "requests", "lessons"] as const;
export type ExportDataset = (typeof EXPORT_DATASETS)[number];

const DEFAULT_DAYS = 90;
const day = z.iso.date();

const rangeSchema = z.object({
  dataset: z.enum(EXPORT_DATASETS),
  from: day.optional(),
  to: day.optional(),
});

export type ExportRange = { dataset: ExportDataset; from: Date; to: Date };

/** `from` and `to` are UTC dates, both inclusive. Null when the parameters make no sense. */
export function parseExportRange(params: URLSearchParams, now: Date): ExportRange | null {
  const parsed = rangeSchema.safeParse({
    dataset: params.get("dataset") ?? undefined,
    from: params.get("from") ?? undefined,
    to: params.get("to") ?? undefined,
  });
  if (!parsed.success) return null;
  const to = parsed.data.to
    ? new Date(new Date(`${parsed.data.to}T00:00:00Z`).getTime() + 86_400_000)
    : now;
  const from = parsed.data.from
    ? new Date(`${parsed.data.from}T00:00:00Z`)
    : new Date(to.getTime() - DEFAULT_DAYS * 86_400_000);
  return from < to ? { dataset: parsed.data.dataset, from, to } : null;
}

type Table = { header: string[]; rows: CsvValue[][] };

const exporters: Record<ExportDataset, (from: Date, to: Date) => Promise<Table>> = {
  async events(from, to) {
    const rows = await db
      .select()
      .from(siteEvents)
      .where(and(gte(siteEvents.createdAt, from), lt(siteEvents.createdAt, to)))
      .orderBy(asc(siteEvents.createdAt));
    return {
      header: [
        "created_at",
        "name",
        "visit_id",
        "path",
        "route",
        "referrer_host",
        "utm_source",
        "utm_medium",
        "utm_campaign",
        "device",
        "props",
      ],
      rows: rows.map((row) => [
        row.createdAt,
        row.name,
        row.visitId,
        row.path,
        row.route,
        row.referrerHost,
        row.utmSource,
        row.utmMedium,
        row.utmCampaign,
        row.device,
        row.props ? JSON.stringify(row.props) : null,
      ]),
    };
  },

  async requests(from, to) {
    const rows = await db
      .select({
        id: requests.id,
        createdAt: requests.createdAt,
        subject: subjects.key,
        level: requests.level,
        goal: requests.goal,
        format: requests.format,
        city: requests.city,
        scheduleSlots: requests.scheduleSlots,
        status: requests.status,
        matchedAt: requests.matchedAt,
        guardianId: requests.guardianId,
      })
      .from(requests)
      .innerJoin(subjects, eq(subjects.id, requests.subjectId))
      .where(and(gte(requests.createdAt, from), lt(requests.createdAt, to)))
      .orderBy(asc(requests.createdAt));
    return {
      header: [
        "id",
        "created_at",
        "subject",
        "level",
        "goal",
        "format",
        "city",
        "schedule_slots",
        "status",
        "matched_at",
        "has_account",
      ],
      rows: rows.map((row) => [
        row.id,
        row.createdAt,
        row.subject,
        row.level,
        row.goal,
        row.format,
        row.city,
        row.scheduleSlots.join(" "),
        row.status,
        row.matchedAt,
        row.guardianId !== null,
      ]),
    };
  },

  async lessons(from, to) {
    const rows = await db
      .select({
        id: lessons.id,
        createdAt: lessons.createdAt,
        startsAt: lessons.startsAt,
        endsAt: lessons.endsAt,
        subject: subjects.key,
        format: lessons.format,
        status: lessons.status,
        paymentMethod: lessons.paymentMethod,
        priceCents: lessons.priceCents,
        discountCents: lessons.discountCents,
        discountSource: lessons.discountSource,
        tutorPayoutCents: lessons.tutorPayoutCents,
        cancellationFeeCents: lessons.cancellationFeeCents,
        cancelledAt: lessons.cancelledAt,
        completedAt: lessons.completedAt,
        requestId: lessons.requestId,
        seriesId: lessons.seriesId,
        tutorProfileId: lessons.tutorProfileId,
        guardianId: lessons.guardianId,
        studentProfileId: lessons.studentProfileId,
      })
      .from(lessons)
      .innerJoin(subjects, eq(subjects.id, lessons.subjectId))
      .where(and(gte(lessons.createdAt, from), lt(lessons.createdAt, to)))
      .orderBy(asc(lessons.createdAt));
    return {
      header: [
        "id",
        "created_at",
        "starts_at",
        "ends_at",
        "subject",
        "format",
        "status",
        "payment_method",
        "price_cents",
        "discount_cents",
        "discount_source",
        "tutor_payout_cents",
        "cancellation_fee_cents",
        "cancelled_at",
        "completed_at",
        "request_id",
        "series_id",
        "tutor_profile_id",
        "guardian_id",
        "student_profile_id",
      ],
      rows: rows.map((row) => [
        row.id,
        row.createdAt,
        row.startsAt,
        row.endsAt,
        row.subject,
        row.format,
        row.status,
        row.paymentMethod,
        row.priceCents,
        row.discountCents,
        row.discountSource,
        row.tutorPayoutCents,
        row.cancellationFeeCents,
        row.cancelledAt,
        row.completedAt,
        row.requestId,
        row.seriesId,
        row.tutorProfileId,
        row.guardianId,
        row.studentProfileId,
      ]),
    };
  },
};

export function exportDataset(range: ExportRange): Promise<Table> {
  return exporters[range.dataset](range.from, range.to);
}
