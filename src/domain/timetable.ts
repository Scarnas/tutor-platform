import type { WeeklyRule } from "./availability";

export type TutorRule = WeeklyRule & { tutorProfileId: string };

/**
 * How many distinct tutors teach in each hour of the week.
 * The result is indexed [hour - firstHour][weekday - 1]; an hour counts for a tutor when any
 * of their weekly windows overlaps it.
 */
export function weeklyCoverage(
  rules: readonly TutorRule[],
  firstHour: number,
  lastHour: number,
): number[][] {
  const rows: number[][] = [];
  for (let hour = firstHour; hour <= lastHour; hour += 1) {
    const row: number[] = [];
    for (let weekday = 1; weekday <= 7; weekday += 1) {
      const tutors = new Set<string>();
      for (const rule of rules) {
        const overlaps = rule.startMinute < (hour + 1) * 60 && hour * 60 < rule.endMinute;
        if (rule.weekday === weekday && overlaps) tutors.add(rule.tutorProfileId);
      }
      row.push(tutors.size);
    }
    rows.push(row);
  }
  return rows;
}
