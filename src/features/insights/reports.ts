import { and, count, desc, eq, gte, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { emailEvents, lessons, requests, siteEvents, subjects } from "@/server/db/schema";
import { bucketDate, localBucket } from "@/server/db/time-buckets";
import { VITAL_METRICS, type VitalMetric } from "./events";

/**
 * Read-only queries behind the admin reports. Weekly series cover twelve weeks; rankings and
 * funnels cover the last thirty days.
 */
const DAY_MS = 86_400_000;
const weeksAgo = (now: Date) => new Date(now.getTime() - 12 * 7 * DAY_MS);
const monthAgo = (now: Date) => new Date(now.getTime() - 30 * DAY_MS);

const total = sql<number>`count(*)::int`;
const visits = sql<number>`count(DISTINCT ${siteEvents.visitId})::int`;
const prop = (key: string) => sql<string | null>`${siteEvents.props}->>${sql.raw(`'${key}'`)}`;
const named = (name: string, since: Date) =>
  and(eq(siteEvents.name, name), gte(siteEvents.createdAt, since));

export async function trafficPerWeek(now: Date) {
  const week = localBucket("week", siteEvents.createdAt);
  const rows = await db
    .select({ week, views: total, visits })
    .from(siteEvents)
    .where(named("page.view", weeksAgo(now)))
    .groupBy(week)
    .orderBy(desc(week));
  return rows.map((row) => ({ ...row, week: bucketDate(row.week) }));
}

export async function topPages(now: Date, route?: string) {
  return db
    .select({ path: sql<string>`${siteEvents.path}`, views: total, visits })
    .from(siteEvents)
    .where(
      and(
        named("page.view", monthAgo(now)),
        isNotNull(siteEvents.path),
        route ? eq(siteEvents.route, route) : undefined,
      ),
    )
    .groupBy(siteEvents.path)
    .orderBy(desc(total), siteEvents.path)
    .limit(route ? 10 : 20);
}

/** Where visits came from: other sites, and the campaign tags on links we placed ourselves. */
export async function trafficSources(now: Date) {
  const since = monthAgo(now);
  const [referrers, campaigns, devices] = await Promise.all([
    db
      .select({ host: sql<string>`${siteEvents.referrerHost}`, visits })
      .from(siteEvents)
      .where(and(named("page.view", since), isNotNull(siteEvents.referrerHost)))
      .groupBy(siteEvents.referrerHost)
      .orderBy(desc(visits), siteEvents.referrerHost)
      .limit(15),
    db
      .select({
        source: sql<string>`${siteEvents.utmSource}`,
        medium: siteEvents.utmMedium,
        campaign: siteEvents.utmCampaign,
        visits,
      })
      .from(siteEvents)
      .where(and(named("page.view", since), isNotNull(siteEvents.utmSource)))
      .groupBy(siteEvents.utmSource, siteEvents.utmMedium, siteEvents.utmCampaign)
      .orderBy(desc(visits), siteEvents.utmSource)
      .limit(15),
    db
      .select({ device: sql<string>`${siteEvents.device}`, visits })
      .from(siteEvents)
      .where(and(named("page.view", since), isNotNull(siteEvents.device)))
      .groupBy(siteEvents.device)
      .orderBy(desc(visits)),
  ]);
  return { referrers, campaigns, devices };
}

/** What people filter the tutor list by, and how often that finds nobody. */
export async function searchDemand(now: Date) {
  const subject = prop("subject");
  const level = prop("level");
  return db
    .select({
      subject,
      level,
      searches: total,
      empty: sql<number>`count(*) FILTER (WHERE ${prop("results")} = '0')::int`,
    })
    .from(siteEvents)
    .where(named("tutors.search", monthAgo(now)))
    .groupBy(subject, level)
    .orderBy(desc(total), subject, level)
    .limit(30);
}

/** Exact filter combinations that returned no tutor: demand the agency cannot serve yet. */
export async function unmetSearches(now: Date) {
  const subject = prop("subject");
  const level = prop("level");
  const format = prop("format");
  const language = prop("language");
  const maxPrice = prop("maxPrice");
  return db
    .select({ subject, level, format, language, maxPrice, searches: total })
    .from(siteEvents)
    .where(and(named("tutors.search", monthAgo(now)), sql`${prop("results")} = '0'`))
    .groupBy(subject, level, format, language, maxPrice)
    .orderBy(desc(total), subject, level)
    .limit(20);
}

/** What families asked for in requests, which is demand stated outright. */
export async function requestDemand(now: Date) {
  const since = gte(requests.createdAt, monthAgo(now));
  const [bySubject, byGoal, byCity] = await Promise.all([
    db
      .select({ subject: subjects.key, level: requests.level, requests: count() })
      .from(requests)
      .innerJoin(subjects, eq(subjects.id, requests.subjectId))
      .where(since)
      .groupBy(subjects.key, requests.level)
      .orderBy(desc(count()), subjects.key, requests.level)
      .limit(20),
    db
      .select({ goal: requests.goal, requests: count() })
      .from(requests)
      .where(since)
      .groupBy(requests.goal)
      .orderBy(desc(count())),
    db
      .select({ city: sql<string>`${requests.city}`, requests: count() })
      .from(requests)
      .where(and(since, isNotNull(requests.city)))
      .groupBy(requests.city)
      .orderBy(desc(count()), requests.city)
      .limit(10),
  ]);
  return { bySubject, byGoal, byCity };
}

const HOLDING = ["confirmed", "completed", "no_show"] as const;

/**
 * From opening the request form to a first lesson. The form steps are anonymous visits; from
 * "submitted" on, the numbers are the requests themselves.
 */
export async function requestFunnel(now: Date) {
  const since = monthAgo(now);
  const step = sql<number>`(${prop("step")})::int`;
  const [steps, [outcome]] = await Promise.all([
    db
      .select({ step, visits })
      .from(siteEvents)
      .where(named("request.step", since))
      .groupBy(step)
      .orderBy(step),
    db
      .select({
        submitted: sql<number>`count(DISTINCT ${requests.id})::int`,
        matched: sql<number>`count(DISTINCT ${requests.id}) FILTER (WHERE ${requests.matchedAt} IS NOT NULL)::int`,
        withLesson: sql<number>`count(DISTINCT ${requests.id}) FILTER (WHERE ${lessons.id} IS NOT NULL)::int`,
      })
      .from(requests)
      .leftJoin(
        lessons,
        and(eq(lessons.requestId, requests.id), inArray(lessons.status, [...HOLDING])),
      )
      .where(gte(requests.createdAt, since)),
  ]);
  const [timing] = await db
    .select({
      medianHoursToMatch: sql<
        number | null
      >`percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM ${requests.matchedAt} - ${requests.createdAt}) / 3600)`,
    })
    .from(requests)
    .where(and(gte(requests.createdAt, since), isNotNull(requests.matchedAt)));
  return {
    steps,
    submitted: outcome?.submitted ?? 0,
    matched: outcome?.matched ?? 0,
    withLesson: outcome?.withLesson ?? 0,
    medianHoursToMatch: timing?.medianHoursToMatch ?? null,
  };
}

/** From opening a tutor's booking page to a lesson that holds its time. */
export async function bookingFunnel(now: Date) {
  const since = monthAgo(now);
  const [stages, [created]] = await Promise.all([
    db
      .select({ name: siteEvents.name, visits })
      .from(siteEvents)
      .where(
        and(
          inArray(siteEvents.name, ["booking.opened", "booking.slot_selected"]),
          gte(siteEvents.createdAt, since),
        ),
      )
      .groupBy(siteEvents.name),
    db
      .select({
        booked: total,
        confirmed: sql<number>`count(*) FILTER (WHERE ${lessons.status} IN ('confirmed', 'completed', 'no_show'))::int`,
      })
      .from(lessons)
      .where(gte(lessons.createdAt, since)),
  ]);
  const stage = (name: string) => stages.find((row) => row.name === name)?.visits ?? 0;
  return {
    opened: stage("booking.opened"),
    slotSelected: stage("booking.slot_selected"),
    booked: created?.booked ?? 0,
    confirmed: created?.confirmed ?? 0,
  };
}

export type RouteVitals = { route: string; samples: number } & Record<VitalMetric, number | null>;

/** The 75th percentile of each Web Vital per kind of page, which is how they are judged. */
export async function vitalsByRoute(now: Date): Promise<RouteVitals[]> {
  const route = sql<string>`coalesce(${siteEvents.route}, ${siteEvents.path})`;
  const p75 = (metric: VitalMetric) =>
    sql<
      number | null
    >`percentile_cont(0.75) WITHIN GROUP (ORDER BY (${prop("value")})::float8) FILTER (WHERE ${prop("metric")} = ${sql.raw(`'${metric}'`)})`;
  const columns = Object.fromEntries(VITAL_METRICS.map((metric) => [metric, p75(metric)])) as {
    [Metric in VitalMetric]: ReturnType<typeof p75>;
  };
  return db
    .select({ route, samples: total, ...columns })
    .from(siteEvents)
    .where(named("vital", monthAgo(now)))
    .groupBy(route)
    .orderBy(desc(total), route)
    .limit(25);
}

export async function errorsPerDay(now: Date) {
  const day = localBucket("day", siteEvents.createdAt);
  const rows = await db
    .select({
      day,
      server: sql<number>`count(*) FILTER (WHERE ${siteEvents.name} = 'error.server')::int`,
      client: sql<number>`count(*) FILTER (WHERE ${siteEvents.name} = 'error.client')::int`,
    })
    .from(siteEvents)
    .where(
      and(
        inArray(siteEvents.name, ["error.server", "error.client"]),
        gte(siteEvents.createdAt, new Date(now.getTime() - 14 * DAY_MS)),
      ),
    )
    .groupBy(day)
    .orderBy(desc(day));
  return rows.map((row) => ({ ...row, day: bucketDate(row.day) }));
}

/** Which pages fail, and with what, so the same digest can be found in the logs. */
export async function errorsByRoute(now: Date) {
  const route = sql<string | null>`coalesce(${siteEvents.route}, ${siteEvents.path})`;
  const errorName = prop("errorName");
  return db
    .select({ name: siteEvents.name, route, errorName, errors: total })
    .from(siteEvents)
    .where(
      and(
        inArray(siteEvents.name, ["error.server", "error.client"]),
        gte(siteEvents.createdAt, monthAgo(now)),
      ),
    )
    .groupBy(siteEvents.name, route, errorName)
    .orderBy(desc(total), route)
    .limit(20);
}

export async function notFoundPaths(now: Date) {
  return db
    .select({ path: sql<string>`${siteEvents.path}`, hits: total })
    .from(siteEvents)
    .where(and(named("page.not_found", monthAgo(now)), isNotNull(siteEvents.path)))
    .groupBy(siteEvents.path)
    .orderBy(desc(total), siteEvents.path)
    .limit(20);
}

export async function emailsPerWeek(now: Date) {
  const week = localBucket("week", emailEvents.createdAt);
  const rows = await db
    .select({
      week,
      sent: sql<number>`count(*) FILTER (WHERE ${emailEvents.status} = 'sent')::int`,
      failed: sql<number>`count(*) FILTER (WHERE ${emailEvents.status} = 'failed')::int`,
    })
    .from(emailEvents)
    .where(gte(emailEvents.createdAt, weeksAgo(now)))
    .groupBy(week)
    .orderBy(desc(week));
  return rows.map((row) => ({ ...row, week: bucketDate(row.week) }));
}
