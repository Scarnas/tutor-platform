import { describe, expect, it } from "vitest";
import { siteEventSchema } from "@/features/insights/events";
import {
  batchToRows,
  classifyDevice,
  isBot,
  referrerHost,
  sanitizeTag,
  scrubPath,
} from "@/features/insights/normalize";
import { toCsv } from "@/lib/csv";

const CHROME =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const VISIT = "7b0d9a52-3c5e-4f0a-9a44-0f6f4f1f2a10";
const context = { userAgent: CHROME, appUrl: "https://tutorbase.example" };

describe("site event schema", () => {
  it("accepts the events the site sends", () => {
    for (const event of [
      { name: "page.view", path: "/korepetitoriai", route: "/tutors" },
      { name: "page.not_found", path: "/nera" },
      {
        name: "tutors.search",
        path: "/korepetitoriai",
        props: { subject: "matematika", level: "upper_secondary", maxPrice: 25, results: 0 },
      },
      { name: "request.step", path: "/uzklausa", props: { step: 3 } },
      { name: "booking.slot_selected", path: "/rezervuoti/a", props: { durationMinutes: 60 } },
      { name: "payment.returned", path: "/mokejimas/grizimas", props: { outcome: "failed" } },
      { name: "vital", path: "/", props: { metric: "LCP", value: 1830, rating: "good" } },
      { name: "error.client", path: "/", props: { source: "window", errorName: "TypeError" } },
    ]) {
      expect(siteEventSchema.safeParse(event).success, event.name).toBe(true);
    }
  });

  it("rejects unknown names, extra props and free text", () => {
    for (const event of [
      { name: "user.identified", path: "/" },
      { name: "error.server", path: "/", props: { errorName: "Error" } },
      { name: "page.view", path: "/", props: { email: "a@b.lt" } },
      { name: "request.step", path: "/uzklausa", props: { step: 3, note: "Jonas" } },
      { name: "request.step", path: "/uzklausa", props: { step: 9 } },
      { name: "tutors.search", path: "/", props: { subject: "astrologija", results: 1 } },
      { name: "booking.slot_selected", path: "/", props: { durationMinutes: 61 } },
      { name: "error.client", path: "/", props: { source: "window", errorName: "a b <c>" } },
      { name: "page.view", path: "/korepetitoriai?email=a@b.lt" },
      { name: "page.view", path: "https://example.com/" },
    ]) {
      expect(siteEventSchema.safeParse(event).success, JSON.stringify(event)).toBe(false);
    }
  });
});

describe("normalising what a browser sends", () => {
  it("keeps only the host of an outside referrer", () => {
    expect(referrerHost("https://www.google.com/search?q=korepetitorius", context.appUrl)).toBe(
      "google.com",
    );
    expect(referrerHost("https://tutorbase.example/kainos", context.appUrl)).toBeNull();
    expect(referrerHost("android-app://com.facebook.katana", context.appUrl)).toBeNull();
    expect(referrerHost("not a url", context.appUrl)).toBeNull();
    expect(referrerHost(undefined, context.appUrl)).toBeNull();
  });

  it("keeps campaign tags only when they are short codes", () => {
    expect(sanitizeTag(" Facebook ")).toBe("facebook");
    expect(sanitizeTag("rudens-akcija_2026")).toBe("rudens-akcija_2026");
    expect(sanitizeTag("jonas@example.lt")).toBeNull();
    expect(sanitizeTag("a b")).toBeNull();
    expect(sanitizeTag("x".repeat(65))).toBeNull();
    expect(sanitizeTag(undefined)).toBeNull();
  });

  it("classifies devices and recognises automated clients", () => {
    expect(classifyDevice(CHROME)).toBe("desktop");
    expect(classifyDevice(IPHONE)).toBe("mobile");
    expect(classifyDevice("Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)")).toBe("tablet");
    expect(classifyDevice("Mozilla/5.0 (Linux; Android 15; SM-X710) Safari/537.36")).toBe("tablet");
    expect(classifyDevice("Mozilla/5.0 (Linux; Android 15; Pixel 9) Mobile Safari/537.36")).toBe(
      "mobile",
    );
    expect(isBot("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")).toBe(
      true,
    );
    expect(isBot("curl/8.7.1")).toBe(true);
    expect(isBot(null)).toBe(true);
    expect(isBot(CHROME)).toBe(false);
  });

  it("removes record ids from paths", () => {
    expect(scrubPath("/paskyra/pamokos/00000000-0000-4000-8000-000000000000")).toBe(
      "/paskyra/pamokos/[id]",
    );
    expect(scrubPath("/korepetitorius/jonas-pavyzdys")).toBe("/korepetitorius/jonas-pavyzdys");
  });
});

describe("turning a batch into rows", () => {
  const view = {
    name: "page.view",
    path: "/",
    route: "/",
    referrer: "https://www.delfi.lt/straipsnis?id=1",
    utmSource: "Newsletter",
    utmCampaign: "ne kodas",
  };

  it("stores coarse facts only and drops invalid events one by one", () => {
    const rows = batchToRows(
      {
        visitId: VISIT,
        events: [view, { name: "nonsense", path: "/" }, { name: "booking.opened", path: "/x" }],
      },
      { ...context, userAgent: IPHONE },
    );
    expect(rows).toEqual([
      {
        name: "page.view",
        visitId: VISIT,
        path: "/",
        route: "/",
        device: "mobile",
        props: null,
        referrerHost: "delfi.lt",
        utmSource: "newsletter",
        utmMedium: null,
        utmCampaign: null,
      },
      {
        name: "booking.opened",
        visitId: VISIT,
        path: "/x",
        route: null,
        device: "mobile",
        props: null,
      },
    ]);
  });

  it("yields nothing for bots, malformed batches and oversized ones", () => {
    const batch = { visitId: VISIT, events: [view] };
    expect(batchToRows(batch, { ...context, userAgent: "Googlebot/2.1" })).toEqual([]);
    expect(batchToRows({ ...batch, visitId: "me" }, context)).toEqual([]);
    expect(batchToRows({ visitId: VISIT, events: Array(21).fill(view) }, context)).toEqual([]);
    expect(batchToRows("text", context)).toEqual([]);
  });
});

describe("CSV", () => {
  it("quotes, escapes and writes dates as ISO strings", () => {
    const csv = toCsv(
      ["a", "b", "c"],
      [
        ['say "hi"', "x,y", null],
        [new Date("2026-10-14T08:00:00Z"), 12, true],
      ],
    );
    expect(csv).toBe('﻿a,b,c\r\n"say ""hi""","x,y",\r\n2026-10-14T08:00:00.000Z,12,true\r\n');
  });

  it("neutralises cells a spreadsheet would run as a formula", () => {
    const csv = toCsv(["tag"], [["=HYPERLINK(1)"], ["+1"], ["-1"], ["@x"], [-5]]);
    expect(csv.split("\r\n").slice(1, 6)).toEqual(["'=HYPERLINK(1)", "'+1", "'-1", "'@x", "-5"]);
  });
});
