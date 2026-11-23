import type { WeeklyRule } from "./availability";
import { examTrackForGoal, type ExamTrack, type RequestGoal } from "./levels";
import { SCHEDULE_SLOT_WINDOWS, type ScheduleSlot } from "./schedule-slots";

export type MatchRequest = {
  subjectId: string;
  level: number;
  goal: RequestGoal;
  format: "online" | "in_person" | "either";
  city: string | null;
  scheduleSlots: readonly ScheduleSlot[];
};

export type MatchCandidate = {
  tutorProfileId: string;
  offersOnline: boolean;
  offersInPerson: boolean;
  city: string | null;
  subjects: readonly {
    subjectId: string;
    minLevel: number;
    maxLevel: number;
    hourlyRateCents: number;
    examTracks: readonly ExamTrack[];
  }[];
  rules: readonly WeeklyRule[];
};

export type MatchReason =
  "exam_track" | "schedule_full" | "schedule_partial" | "in_person_same_city";

export type MatchResult = {
  tutorProfileId: string;
  score: number;
  hourlyRateCents: number;
  /** How many of the requested time-of-week slots the tutor's weekly rules reach. */
  matchedSlots: number;
  reasons: MatchReason[];
};

const sameCity = (a: string | null, b: string | null): boolean =>
  a !== null && b !== null && a.trim().toLocaleLowerCase("lt") === b.trim().toLocaleLowerCase("lt");

function formatFits(request: MatchRequest, candidate: MatchCandidate): boolean {
  const inPersonPossible = candidate.offersInPerson && sameCity(candidate.city, request.city);
  if (request.format === "online") return candidate.offersOnline;
  if (request.format === "in_person") return inPersonPossible;
  return candidate.offersOnline || inPersonPossible;
}

function coversSlot(rules: readonly WeeklyRule[], slot: ScheduleSlot): boolean {
  const window = SCHEDULE_SLOT_WINDOWS[slot];
  return rules.some(
    (rule) =>
      window.weekdays.includes(rule.weekday) &&
      rule.startMinute < window.endMinute &&
      window.startMinute < rule.endMinute,
  );
}

/**
 * Ranks approved tutors for a request. Subject, level and format are hard requirements; exam
 * experience and schedule overlap raise the score. The result is a suggestion for the admin,
 * who makes the final match.
 */
export function rankTutors(
  request: MatchRequest,
  candidates: readonly MatchCandidate[],
): MatchResult[] {
  const track = examTrackForGoal(request.goal);
  const results: MatchResult[] = [];

  for (const candidate of candidates) {
    const offering = candidate.subjects.find(
      (subject) =>
        subject.subjectId === request.subjectId &&
        subject.minLevel <= request.level &&
        request.level <= subject.maxLevel,
    );
    if (!offering || !formatFits(request, candidate)) continue;

    const reasons: MatchReason[] = [];
    let score = 0;

    if (track && offering.examTracks.includes(track)) {
      score += 30;
      reasons.push("exam_track");
    }

    const matchedSlots = request.scheduleSlots.filter((slot) =>
      coversSlot(candidate.rules, slot),
    ).length;
    if (matchedSlots > 0) {
      const isFull = matchedSlots === request.scheduleSlots.length;
      score += isFull ? 40 : 20;
      reasons.push(isFull ? "schedule_full" : "schedule_partial");
    }

    if (
      request.format !== "online" &&
      candidate.offersInPerson &&
      sameCity(candidate.city, request.city)
    ) {
      score += 10;
      reasons.push("in_person_same_city");
    }

    results.push({
      tutorProfileId: candidate.tutorProfileId,
      score,
      hourlyRateCents: offering.hourlyRateCents,
      matchedSlots,
      reasons,
    });
  }

  return results.toSorted(
    (a, b) =>
      b.score - a.score ||
      a.hourlyRateCents - b.hourlyRateCents ||
      a.tutorProfileId.localeCompare(b.tutorProfileId),
  );
}
