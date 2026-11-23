import { percentOf } from "./pricing";
import { hoursBetween } from "./time";

export type CancellationActor = "guardian" | "tutor" | "admin";

export type CancellationPolicy = { freeUntilHoursBefore: number; lateFeePercent: number };

export type CancellationOutcome = {
  /** True when the client gets the full price back. */
  isFree: boolean;
  feeCents: number;
  refundCents: number;
};

/**
 * What a cancellation costs. Only a client cancelling late pays a fee; when the tutor or the
 * agency cancels, the client is always refunded in full.
 */
export function decideCancellation(input: {
  actor: CancellationActor;
  startsAt: Date;
  now: Date;
  priceCents: number;
  policy: CancellationPolicy;
}): CancellationOutcome {
  const { actor, startsAt, now, priceCents, policy } = input;
  const isLate = actor === "guardian" && !isWithinFreeWindow(startsAt, now, policy);
  const feeCents = isLate ? percentOf(priceCents, policy.lateFeePercent) : 0;
  return { isFree: feeCents === 0, feeCents, refundCents: priceCents - feeCents };
}

/** True while changes are still free: at least `freeUntilHoursBefore` hours remain. */
export function isWithinFreeWindow(
  startsAt: Date,
  now: Date,
  policy: Pick<CancellationPolicy, "freeUntilHoursBefore">,
): boolean {
  return hoursBetween(now, startsAt) >= policy.freeUntilHoursBefore;
}

/** The last instant at which cancelling or rescheduling is still free. */
export function freeChangeDeadline(
  startsAt: Date,
  policy: Pick<CancellationPolicy, "freeUntilHoursBefore">,
): Date {
  return new Date(startsAt.getTime() - policy.freeUntilHoursBefore * 3_600_000);
}
