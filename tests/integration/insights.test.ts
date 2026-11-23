import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { matchRequest } from "@/features/admin/requests";
import { exportDataset, parseExportRange } from "@/features/insights/export";
import { batchToRows, type SiteEventRow } from "@/features/insights/normalize";
import { deleteExpiredSiteEvents, recordSiteEvents } from "@/features/insights/record";
import {
  bookingFunnel,
  emailsPerWeek,
  errorsByRoute,
  errorsPerDay,
  notFoundPaths,
  requestDemand,
  requestFunnel,
  searchDemand,
  topPages,
  trafficPerWeek,
  trafficSources,
  unmetSearches,
  vitalsByRoute,
} from "@/features/insights/reports";
import { bookLesson } from "@/features/lessons/booking";
import { createRequest } from "@/features/requests/service";
import { toCsv } from "@/lib/csv";
import { closeDatabase, db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import { consumeRateLimit, rateLimitRules } from "@/server/rate-limit";
import {
  bookingInput,
  createAdmin,
  createGuardian,
  createTutor,
  NOW,
  resetDatabase,
} from "./fixtures";

beforeEach(resetDatabase);
afterAll(closeDatabase);

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const APP_URL = "http://localhost:3000";
const visit = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** Posts a batch the way the ingest endpoint does, for one visit. */
async function send(n: number, events: object[], userAgent = CHROME): Promise<void> {
  await recordSiteEvents(
    batchToRows({ visitId: visit(n), events }, { userAgent, appUrl: APP_URL }),
  );
}

const requestInput = (level: number, city: string | null = null) => ({
  subject: "mathematics" as const,
  level,
  goal: "catch_up" as const,
  message: null,
  format: city ? ("in_person" as const) : ("online" as const),
  city,
  scheduleSlots: ["weekday_evening" as const],
  contactName: "Vardenis Pavardenis",
  contactEmail: "vardenis@test.invalid",
  contactPhone: "+37060000000",
  privacyConsent: "on" as const,
});

describe("traffic", () => {
  it("counts views and visits, and reports where visits came from", async () => {
    await send(1, [
      {
        name: "page.view",
        path: "/",
        route: "/",
        referrer: "https://www.google.com/search?q=korepetitorius",
      },
      { name: "page.view", path: "/korepetitoriai", route: "/tutors" },
      { name: "page.view", path: "/korepetitorius/jonas", route: "/tutor/[slug]" },
    ]);
    await send(
      2,
      [
        { name: "page.view", path: "/", route: "/", utmSource: "facebook", utmMedium: "cpc" },
        { name: "page.view", path: "/korepetitorius/jonas", route: "/tutor/[slug]" },
      ],
      IPHONE,
    );
    const now = new Date();

    expect(await trafficPerWeek(now)).toMatchObject([{ views: 5, visits: 2 }]);
    expect(await topPages(now)).toEqual([
      { path: "/", views: 2, visits: 2 },
      { path: "/korepetitorius/jonas", views: 2, visits: 2 },
      { path: "/korepetitoriai", views: 1, visits: 1 },
    ]);
    expect(await topPages(now, "/tutor/[slug]")).toEqual([
      { path: "/korepetitorius/jonas", views: 2, visits: 2 },
    ]);
    expect(await trafficSources(now)).toEqual({
      referrers: [{ host: "google.com", visits: 1 }],
      campaigns: [{ source: "facebook", medium: "cpc", campaign: null, visits: 1 }],
      devices: expect.arrayContaining([
        { device: "desktop", visits: 1 },
        { device: "mobile", visits: 1 },
      ]),
    });
  });

  it("stores nothing that identifies the visitor", async () => {
    await send(1, [
      { name: "page.view", path: "/", referrer: "https://example.com/a?token=secret" },
    ]);
    const [row] = await db.select().from(s.siteEvents);
    expect(Object.keys(row!).toSorted()).toEqual(
      [
        "createdAt",
        "device",
        "id",
        "name",
        "path",
        "props",
        "referrerHost",
        "route",
        "utmCampaign",
        "utmMedium",
        "utmSource",
        "visitId",
      ].toSorted(),
    );
    expect(JSON.stringify(row)).not.toMatch(/Mozilla|secret|token/);
  });
});

describe("demand", () => {
  it("ranks searches and singles out the ones that found nobody", async () => {
    const search = (props: object) => ({ name: "tutors.search", path: "/korepetitoriai", props });
    await send(1, [
      search({ subject: "matematika", level: "upper_secondary", results: 4 }),
      search({ subject: "matematika", level: "upper_secondary", maxPrice: 15, results: 0 }),
      search({ subject: "chemija", format: "in_person", results: 0 }),
    ]);
    await send(2, [search({ subject: "chemija", format: "in_person", results: 0 })]);
    const now = new Date();

    expect(await searchDemand(now)).toEqual([
      { subject: "chemija", level: null, searches: 2, empty: 2 },
      { subject: "matematika", level: "upper_secondary", searches: 2, empty: 1 },
    ]);
    expect(await unmetSearches(now)).toEqual([
      {
        subject: "chemija",
        level: null,
        format: "in_person",
        language: null,
        maxPrice: null,
        searches: 2,
      },
      {
        subject: "matematika",
        level: "upper_secondary",
        format: null,
        language: null,
        maxPrice: "15",
        searches: 1,
      },
    ]);
  });

  it("summarises what requests asked for", async () => {
    await createRequest(requestInput(9), null);
    await createRequest(requestInput(9, "Kaunas"), null);
    await createRequest(requestInput(12, "Kaunas"), null);

    expect(await requestDemand(new Date())).toEqual({
      bySubject: [
        { subject: "mathematics", level: 9, requests: 2 },
        { subject: "mathematics", level: 12, requests: 1 },
      ],
      byGoal: [{ goal: "catch_up", requests: 3 }],
      byCity: [{ city: "Kaunas", requests: 2 }],
    });
  });
});

describe("funnels", () => {
  it("follows requests from the form to a lesson", async () => {
    const step = (n: number) => ({ name: "request.step", path: "/uzklausa", props: { step: n } });
    await send(1, [step(1), step(2), step(3), step(4), step(5)]);
    await send(2, [step(1), step(2)]);
    await send(3, [step(1)]);

    const [admin, tutor, guardian] = await Promise.all([
      createAdmin(),
      createTutor(),
      createGuardian({ creditCents: 5000 }),
    ]);
    const { requestId } = await createRequest(requestInput(9), guardian.guardianId);
    await createRequest(requestInput(10), null);
    await matchRequest({
      requestId,
      tutorProfileId: tutor.tutorProfileId,
      adminUserId: admin.userId,
    });
    const booked = await bookLesson(bookingInput(guardian, tutor), NOW);
    if (!booked.ok) throw new Error(booked.error);
    await db.update(s.lessons).set({ requestId }).where(eq(s.lessons.id, booked.value.lessonId));

    const funnel = await requestFunnel(new Date());
    expect(funnel).toMatchObject({
      steps: [
        { step: 1, visits: 3 },
        { step: 2, visits: 2 },
        { step: 3, visits: 1 },
        { step: 4, visits: 1 },
        { step: 5, visits: 1 },
      ],
      submitted: 2,
      matched: 1,
      withLesson: 1,
    });
    expect(funnel.medianHoursToMatch).toBeGreaterThanOrEqual(0);
    expect(funnel.medianHoursToMatch).toBeLessThan(1);
  });

  it("follows bookings from the page to a paid lesson", async () => {
    await send(1, [
      { name: "booking.opened", path: "/rezervuoti/a" },
      { name: "booking.slot_selected", path: "/rezervuoti/a", props: { durationMinutes: 60 } },
    ]);
    await send(2, [{ name: "booking.opened", path: "/rezervuoti/a" }]);
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    await bookLesson(bookingInput(guardian, tutor), NOW);

    expect(await bookingFunnel(new Date())).toEqual({
      opened: 2,
      slotSelected: 1,
      booked: 1,
      confirmed: 1,
    });
  });
});

describe("site health", () => {
  it("reports the 75th percentile of each vital per kind of page", async () => {
    const lcp = (value: number) => ({
      name: "vital",
      path: "/korepetitorius/jonas",
      route: "/tutor/[slug]",
      props: { metric: "LCP", value, rating: "good" },
    });
    await send(1, [lcp(1000), lcp(2000), lcp(3000), lcp(4000), lcp(5000)]);
    await send(2, [
      {
        name: "vital",
        path: "/",
        route: "/",
        props: { metric: "CLS", value: 0.05, rating: "good" },
      },
    ]);

    expect(await vitalsByRoute(new Date())).toEqual([
      {
        route: "/tutor/[slug]",
        samples: 5,
        LCP: 4000,
        INP: null,
        CLS: null,
        FCP: null,
        TTFB: null,
      },
      { route: "/", samples: 1, LCP: null, INP: null, CLS: 0.05, FCP: null, TTFB: null },
    ]);
  });

  it("counts errors, missing pages and failed emails", async () => {
    await send(1, [
      {
        name: "error.client",
        path: "/",
        route: "/",
        props: { source: "window", errorName: "TypeError" },
      },
      { name: "page.not_found", path: "/senas-puslapis" },
      { name: "page.not_found", path: "/paskyra/pamokos/00000000-0000-4000-8000-000000000000" },
    ]);
    const serverError: SiteEventRow = {
      name: "error.server",
      route: "/[locale]/(site)/tutors/page",
      props: { routeType: "render", errorName: "Error", digest: "123" },
    };
    await recordSiteEvents([serverError, serverError]);
    await db.insert(s.emailEvents).values([
      { template: "request_received", toEmail: "a@test.invalid", payload: {}, status: "sent" },
      { template: "request_received", toEmail: "b@test.invalid", payload: {}, status: "failed" },
    ]);
    const now = new Date();

    expect(await errorsPerDay(now)).toMatchObject([{ server: 2, client: 1 }]);
    expect(await errorsByRoute(now)).toEqual([
      {
        name: "error.server",
        route: "/[locale]/(site)/tutors/page",
        errorName: "Error",
        errors: 2,
      },
      { name: "error.client", route: "/", errorName: "TypeError", errors: 1 },
    ]);
    expect(await notFoundPaths(now)).toEqual([
      { path: "/paskyra/pamokos/[id]", hits: 1 },
      { path: "/senas-puslapis", hits: 1 },
    ]);
    expect(await emailsPerWeek(now)).toMatchObject([{ sent: 1, failed: 1 }]);
  });
});

describe("retention and limits", () => {
  it("deletes only events older than the retention period", async () => {
    const now = new Date("2026-10-14T03:17:00Z");
    await db.insert(s.siteEvents).values([
      { name: "page.view", path: "/old", createdAt: new Date("2024-10-13T00:00:00Z") },
      { name: "page.view", path: "/kept", createdAt: new Date("2024-10-15T00:00:00Z") },
    ]);
    await deleteExpiredSiteEvents(now);
    expect((await db.select().from(s.siteEvents)).map((row) => row.path)).toEqual(["/kept"]);
  });

  it("stops counting an address that sends too many batches", async () => {
    const now = new Date("2026-10-14T09:00:00Z");
    expect(await consumeRateLimit("siteEvent", "198.51.100.7", now)).toBe(true);
    await db.update(s.rateLimits).set({ count: rateLimitRules.siteEvent.limit });
    expect(await consumeRateLimit("siteEvent", "198.51.100.7", now)).toBe(false);
  });
});

describe("CSV export", () => {
  const now = new Date("2026-10-14T09:00:00Z");
  const range = (query: string) => parseExportRange(new URLSearchParams(query), now);

  it("reads a date range, inclusive at both ends, defaulting to ninety days", () => {
    expect(range("dataset=events")).toEqual({
      dataset: "events",
      from: new Date("2026-07-16T09:00:00Z"),
      to: now,
    });
    expect(range("dataset=lessons&from=2026-09-01&to=2026-09-30")).toEqual({
      dataset: "lessons",
      from: new Date("2026-09-01T00:00:00Z"),
      to: new Date("2026-10-01T00:00:00Z"),
    });
    for (const query of [
      "dataset=users",
      "",
      "dataset=events&from=yesterday",
      "dataset=events&from=2026-10-02&to=2026-10-01",
    ]) {
      expect(range(query), query).toBeNull();
    }
  });

  it("exports requests and lessons without personal details", async () => {
    const [guardian, tutor] = await Promise.all([
      createGuardian({ creditCents: 5000 }),
      createTutor(),
    ]);
    await createRequest({ ...requestInput(9, "Kaunas"), message: "Sūnui sunku" }, null);
    await bookLesson(bookingInput(guardian, tutor), NOW);
    await send(1, [{ name: "page.view", path: "/", route: "/" }]);
    const all = { from: new Date(0), to: new Date(Date.now() + 60_000) };

    const requests = await exportDataset({ dataset: "requests", ...all });
    expect(requests.rows).toHaveLength(1);
    expect(requests.rows[0]).toEqual(
      expect.arrayContaining(["mathematics", 9, "catch_up", "in_person", "Kaunas", "new", false]),
    );
    const lessons = await exportDataset({ dataset: "lessons", ...all });
    expect(lessons.rows).toHaveLength(1);
    expect(lessons.rows[0]).toEqual(expect.arrayContaining(["mathematics", "online", "confirmed"]));
    const events = await exportDataset({ dataset: "events", ...all });
    expect(events.rows).toHaveLength(1);

    const csv = [requests, lessons, events].map((table) => toCsv(table.header, table.rows)).join();
    expect(csv).not.toMatch(/Vardenis|test\.invalid|\+370|Sūnui|Mokinys|Test Tutor/);
  });
});
