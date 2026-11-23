import { describe, expect, it } from "vitest";
import { getPageMeta } from "@/content/meta";
import { localizedPath } from "@/content/paths";
import { indexableRoutes, pathnames } from "@/content/routes";
import { subjectCatalog } from "@/content/subjects";
import { buildIcs } from "@/lib/ics";
import { slugify, uniqueSlug } from "@/lib/slug";
import { normalizeLithuanianPhone } from "@/lib/validation";

describe("routing config", () => {
  it("builds Lithuanian paths with parameters and a query string", () => {
    expect(localizedPath("/")).toBe("/");
    expect(
      localizedPath({ pathname: "/tutors/[subject]", params: { subject: "matematika" } }),
    ).toBe("/korepetitoriai/matematika");
    expect(localizedPath({ pathname: "/verify-email", query: { token: "a b" } })).toBe(
      "/patvirtinti-el-pasta?token=a+b",
    );
  });

  it("fails loudly when a parameter is missing", () => {
    expect(() => localizedPath({ pathname: "/tutor/[slug]" })).toThrow(/slug/);
  });

  it("uses lowercase ASCII slugs with no trailing slash, and no duplicates", () => {
    const paths = Object.values(pathnames).map((entry) =>
      typeof entry === "string" ? entry : entry.lt,
    );
    for (const path of paths) expect(path).toMatch(/^\/$|^(\/(\[[a-z]+\]|[a-z0-9-]+))+$/);
    expect(new Set(paths).size).toBe(paths.length);
    const subjectSlugs = subjectCatalog.map((subject) => subject.slug);
    expect(new Set(subjectSlugs).size).toBe(subjectSlugs.length);
  });
});

describe("getPageMeta", () => {
  it("returns title, description, canonical and OpenGraph data for a static page", () => {
    const meta = getPageMeta("/pricing");
    expect(meta.title).toBe("Kainos");
    expect(meta.description).toBeTruthy();
    expect(meta.alternates?.canonical).toBe("/kainos");
    expect(meta.openGraph).toMatchObject({ url: "/kainos", siteName: "TutorBase", locale: "lt_LT" });
  });

  it("fills placeholders and lets a content file override the catalogue", () => {
    const meta = getPageMeta("/tutors/[subject]", {
      params: { subject: "fizika" },
      values: { subject: "Fizika" },
      override: { description: "Iš turinio failo" },
    });
    expect(meta.title).toBe("Fizika: korepetitoriai");
    expect(meta.description).toBe("Iš turinio failo");
    expect(meta.alternates?.canonical).toBe("/korepetitoriai/fizika");
  });

  it("keeps private pages out of search indexes and public ones in", () => {
    expect(getPageMeta("/account").robots).toEqual({ index: false, follow: false });
    for (const route of indexableRoutes) expect(getPageMeta(route).robots).toBeUndefined();
  });
});

describe("slugs and phone numbers", () => {
  it("transliterates Lithuanian letters", () => {
    expect(slugify("Rūta Žemaitė")).toBe("ruta-zemaite");
    expect(slugify("  Ąžuolas  Šėšupė-Čiurlionis ")).toBe("azuolas-sesupe-ciurlionis");
  });

  it("appends a number when a slug is taken", async () => {
    const taken = new Set(["jonas-jonaitis", "jonas-jonaitis-2"]);
    expect(await uniqueSlug("jonas-jonaitis", async (slug) => taken.has(slug))).toBe(
      "jonas-jonaitis-3",
    );
  });

  it("normalises the ways Lithuanian numbers are written", () => {
    for (const input of [
      "+370 612 34567",
      "8 612 34567",
      "0 612 34567",
      "370-612-34567",
      "00370 (612) 34567",
    ]) {
      expect(normalizeLithuanianPhone(input)).toBe("+37061234567");
    }
    expect(normalizeLithuanianPhone("612 34567")).toBeNull();
    expect(normalizeLithuanianPhone("+44 20 7946 0958")).toBeNull();
  });
});

describe("buildIcs", () => {
  const ics = buildIcs({
    uid: "lesson-1@tutorbase",
    start: new Date("2026-10-15T07:00:00Z"),
    end: new Date("2026-10-15T08:00:00Z"),
    stamp: new Date("2026-10-12T09:00:00Z"),
    summary: "Matematikos pamoka; 9, klasė",
    description: "Korepetitorius: Jonas.\nMokinys: Lukas.",
  });

  it("writes UTC times and CRLF line endings", () => {
    expect(ics).toContain("DTSTART:20261015T070000Z\r\n");
    expect(ics).toContain("DTEND:20261015T080000Z\r\n");
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });

  it("escapes separators and newlines in text", () => {
    expect(ics).toContain("SUMMARY:Matematikos pamoka\; 9\\, klasė");
    expect(ics).toContain("DESCRIPTION:Korepetitorius: Jonas.\\nMokinys: Lukas.");
  });

  it("folds lines longer than 75 octets", () => {
    const long = buildIcs({
      uid: "x",
      start: new Date(0),
      end: new Date(1),
      stamp: new Date(0),
      summary: "ž".repeat(80),
    });
    for (const line of long.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
