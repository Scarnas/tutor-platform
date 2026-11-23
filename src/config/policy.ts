/**
 * Business policy values. Domain modules receive these as arguments, so changing a rule means
 * changing a number here and nothing else.
 */
export const policy = {
  timeZone: "Europe/Vilnius",
  currency: "EUR",
  cancellation: {
    /** Cancelling or rescheduling at least this long before the lesson is free. */
    freeUntilHoursBefore: 24,
    /** Share of the lesson price kept when cancelling later than that. */
    lateFeePercent: 100,
  },
  booking: {
    lessonDurationsMinutes: [45, 60, 90],
    slotStepMinutes: 30,
    /** A lesson cannot start sooner than this from now. */
    minLeadHours: 12,
    /** How far ahead the calendar opens. */
    maxAdvanceDays: 42,
    /** An unpaid card booking holds its slot for this long. */
    paymentHoldMinutes: 30,
    /** The most weeks a weekly series can be booked for in one go. */
    maxSeriesWeeks: 6,
  },
  pricing: {
    /** Share of the lesson price retained by the agency. */
    agencyCommissionPercent: 25,
    minHourlyRateCents: 1000,
    maxHourlyRateCents: 15000,
  },
  welcomeOffer: {
    /** Percent off a family's first lessons, in order: the first is free. */
    percentByLesson: [100, 20, 20, 20],
    /** The most the offer takes off one lesson, so a long lesson is not given away whole. */
    maxDiscountCents: 3000,
  },
  packages: [
    { key: "balance-100", priceCents: 10000, creditCents: 10000 },
    { key: "balance-250", priceCents: 25000, creditCents: 26000 },
    { key: "balance-500", priceCents: 50000, creditCents: 53500 },
  ],
  reminders: { hoursBefore: [24, 1] },
  requests: {
    /** Stated to requesters as the time within which the agency replies. */
    responseBusinessDays: 2,
  },
  consent: {
    /** Students younger than this never get their own login. */
    minimumStudentLoginAge: 16,
    documentVersion: "2026-10-01",
  },
  auth: {
    sessionDays: 30,
    emailVerificationHours: 48,
    passwordResetMinutes: 60,
    studentInviteDays: 7,
    minPasswordLength: 10,
  },
  insights: {
    /** Anonymous site events older than this are deleted by the nightly cleanup. */
    retentionMonths: 24,
  },
} as const;

export type Policy = typeof policy;
export type PackageOffer = Policy["packages"][number];
export type PackageOfferKey = PackageOffer["key"];
