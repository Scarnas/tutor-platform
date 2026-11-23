import { describe, expect, it } from "vitest";
import { canHaveOwnLogin, isMinor, minimumAge } from "@/domain/consent";
import { rankTutors, type MatchCandidate, type MatchRequest } from "@/domain/matching";

const MATH = "subject-math";
const PHYSICS = "subject-physics";

const request: MatchRequest = {
  subjectId: MATH,
  level: 10,
  goal: "exam_pupp",
  format: "online",
  city: null,
  scheduleSlots: ["weekday_evening", "weekend_morning"],
};

const candidate = (id: string, overrides: Partial<MatchCandidate> = {}): MatchCandidate => ({
  tutorProfileId: id,
  offersOnline: true,
  offersInPerson: false,
  city: null,
  subjects: [{ subjectId: MATH, minLevel: 5, maxLevel: 12, hourlyRateCents: 2500, examTracks: [] }],
  rules: [],
  ...overrides,
});

describe("rankTutors", () => {
  it("excludes tutors who do not teach the subject at that level", () => {
    const results = rankTutors(request, [
      candidate("wrong-subject", {
        subjects: [
          { subjectId: PHYSICS, minLevel: 5, maxLevel: 12, hourlyRateCents: 2500, examTracks: [] },
        ],
      }),
      candidate("too-low", {
        subjects: [
          { subjectId: MATH, minLevel: 1, maxLevel: 8, hourlyRateCents: 2500, examTracks: [] },
        ],
      }),
      candidate("fits"),
    ]);
    expect(results.map((result) => result.tutorProfileId)).toEqual(["fits"]);
  });

  it("requires the same city for in-person lessons", () => {
    const inPerson: MatchRequest = { ...request, format: "in_person", city: "Vilnius" };
    const results = rankTutors(inPerson, [
      candidate("online-only"),
      candidate("kaunas", { offersInPerson: true, city: "Kaunas" }),
      candidate("vilnius", { offersInPerson: true, city: " vilnius " }),
    ]);
    expect(results.map((result) => result.tutorProfileId)).toEqual(["vilnius"]);
    expect(results[0]?.reasons).toContain("in_person_same_city");
  });

  it("accepts either format when the request allows it", () => {
    const either: MatchRequest = { ...request, format: "either", city: "Kaunas" };
    const results = rankTutors(either, [
      candidate("online"),
      candidate("in-person-elsewhere", {
        offersOnline: false,
        offersInPerson: true,
        city: "Vilnius",
      }),
    ]);
    expect(results.map((result) => result.tutorProfileId)).toEqual(["online"]);
  });

  it("ranks exam experience and schedule overlap above price", () => {
    const evening = { weekday: 2, startMinute: 18 * 60, endMinute: 20 * 60 };
    const saturday = { weekday: 6, startMinute: 10 * 60, endMinute: 12 * 60 };
    const results = rankTutors(request, [
      candidate("cheap-no-overlap", {
        subjects: [
          { subjectId: MATH, minLevel: 5, maxLevel: 12, hourlyRateCents: 1500, examTracks: [] },
        ],
      }),
      candidate("partial", { rules: [evening] }),
      candidate("full-with-exam", {
        rules: [evening, saturday],
        subjects: [
          {
            subjectId: MATH,
            minLevel: 5,
            maxLevel: 12,
            hourlyRateCents: 3200,
            examTracks: ["pupp"],
          },
        ],
      }),
    ]);
    expect(results.map((result) => [result.tutorProfileId, result.score])).toEqual([
      ["full-with-exam", 70],
      ["partial", 20],
      ["cheap-no-overlap", 0],
    ]);
    expect(results[0]?.reasons).toEqual(["exam_track", "schedule_full"]);
    expect(results[1]?.matchedSlots).toBe(1);
  });

  it("breaks ties by lower price, then by id for a stable order", () => {
    const priced = (id: string, rate: number) =>
      candidate(id, {
        subjects: [
          { subjectId: MATH, minLevel: 5, maxLevel: 12, hourlyRateCents: rate, examTracks: [] },
        ],
      });
    const results = rankTutors(request, [priced("b", 2500), priced("c", 2000), priced("a", 2500)]);
    expect(results.map((result) => result.tutorProfileId)).toEqual(["c", "a", "b"]);
  });
});

describe("consent age rules", () => {
  const now = new Date("2026-10-12T00:00:00Z");

  it("assumes the youngest possible age from a birth year", () => {
    expect(minimumAge(2010, now)).toBe(15);
    expect(minimumAge(2009, now)).toBe(16);
  });

  it("gates a student login at 16", () => {
    expect(canHaveOwnLogin(2010, now, 16)).toBe(false);
    expect(canHaveOwnLogin(2009, now, 16)).toBe(true);
  });

  it("treats anyone who may still be under 18 as a minor", () => {
    expect(isMinor(2008, now)).toBe(true);
    expect(isMinor(2007, now)).toBe(false);
  });
});

describe("weeklyCoverage", () => {
  it("counts distinct tutors per hour and weekday", async () => {
    const { weeklyCoverage } = await import("@/domain/timetable");
    const rule = (tutorProfileId: string, weekday: number, from: number, to: number) => ({
      tutorProfileId,
      weekday,
      startMinute: from * 60,
      endMinute: to * 60,
    });
    const grid = weeklyCoverage(
      [rule("a", 1, 16, 18), rule("a", 1, 17, 19), rule("b", 1, 17, 18), rule("b", 7, 8, 8.5)],
      8,
      19,
    );
    const monday = grid.map((row) => row[0]);
    expect(monday.slice(8)).toEqual([1, 2, 1, 0]);
    expect(grid[0]?.[6]).toBe(1);
    expect(grid[1]?.[6]).toBe(0);
    expect(grid).toHaveLength(12);
  });
});
