/** Levels 1 to 12 are school grades (klasės); 13 stands for university-level study. */
export const UNIVERSITY_LEVEL = 13;
export const MIN_LEVEL = 1;
export const MAX_LEVEL = UNIVERSITY_LEVEL;
export const LEVELS: readonly number[] = Array.from({ length: MAX_LEVEL }, (_, index) => index + 1);

export const EXAM_TRACKS = ["nmpp", "pupp", "vbe", "mbe"] as const;
export type ExamTrack = (typeof EXAM_TRACKS)[number];

export const REQUEST_GOALS = [
  "improve_grades",
  "catch_up",
  "exam_nmpp",
  "exam_pupp",
  "exam_vbe",
  "exam_mbe",
  "university",
  "other",
] as const;
export type RequestGoal = (typeof REQUEST_GOALS)[number];

const GOAL_TRACKS: Partial<Record<RequestGoal, ExamTrack>> = {
  exam_nmpp: "nmpp",
  exam_pupp: "pupp",
  exam_vbe: "vbe",
  exam_mbe: "mbe",
};

export function examTrackForGoal(goal: RequestGoal): ExamTrack | null {
  return GOAL_TRACKS[goal] ?? null;
}

/**
 * The classes and exams an offer covers. A university subject (aukštoji matematika,
 * programavimas) is always university level, with no school classes or school exams, whatever
 * a form sent.
 */
export function offerScope<
  Offer extends { minLevel: number; maxLevel: number; examTracks?: ExamTrack[] },
>(offer: Offer, universitySubject: boolean): Offer {
  if (!universitySubject) return offer;
  return {
    ...offer,
    minLevel: UNIVERSITY_LEVEL,
    maxLevel: UNIVERSITY_LEVEL,
    ...(offer.examTracks ? { examTracks: [] } : {}),
  };
}

export function isLevel(value: number): boolean {
  return Number.isInteger(value) && value >= MIN_LEVEL && value <= MAX_LEVEL;
}

export type LevelBand = "primary" | "lower_secondary" | "upper_secondary" | "university";

/** Bands used by the directory filter: 1-4, 5-8, 9-12 and university. */
export const LEVEL_BANDS: Record<LevelBand, { min: number; max: number }> = {
  primary: { min: 1, max: 4 },
  lower_secondary: { min: 5, max: 8 },
  upper_secondary: { min: 9, max: 12 },
  university: { min: UNIVERSITY_LEVEL, max: UNIVERSITY_LEVEL },
};

export function rangesOverlap(
  a: { min: number; max: number },
  b: { min: number; max: number },
): boolean {
  return a.min <= b.max && b.min <= a.max;
}
