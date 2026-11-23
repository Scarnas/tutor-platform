/** All amounts are integer cents. */

export function lessonPriceCents(hourlyRateCents: number, durationMinutes: number): number {
  assertPositiveInteger(hourlyRateCents, "hourlyRateCents");
  assertPositiveInteger(durationMinutes, "durationMinutes");
  return Math.round((hourlyRateCents * durationMinutes) / 60);
}

/** The tutor's share once the agency commission is taken. The agency absorbs the rounding. */
export function tutorPayoutCents(priceCents: number, agencyCommissionPercent: number): number {
  assertPercent(agencyCommissionPercent);
  return Math.floor((priceCents * (100 - agencyCommissionPercent)) / 100);
}

/** What the family pays for a lesson: the list price less any discount. */
export function chargedCents(lesson: { priceCents: number; discountCents: number }): number {
  return lesson.priceCents - lesson.discountCents;
}

export function percentOf(amountCents: number, percent: number): number {
  assertPercent(percent);
  return Math.round((amountCents * percent) / 100);
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new RangeError(`${name} must be a positive integer, got ${value}`);
  }
}

function assertPercent(value: number): void {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError(`Percent must be between 0 and 100, got ${value}`);
  }
}
