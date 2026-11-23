import { env } from "@/config/env";
import type { PaymentProvider } from "./provider";
import { createStripeProvider } from "./stripe";

let provider: PaymentProvider | null | undefined;

/**
 * The configured card payment provider, or null when card payments are off or no keys are set
 * (allowed in development). Bookings are then paid from balance credit.
 */
export function getPaymentProvider(): PaymentProvider | null {
  if (provider === undefined) {
    provider =
      env.CARD_PAYMENTS === "on" && env.STRIPE_SECRET_KEY && env.STRIPE_WEBHOOK_SECRET
        ? createStripeProvider(env.STRIPE_SECRET_KEY, env.STRIPE_WEBHOOK_SECRET)
        : null;
  }
  return provider;
}

/** Lets tests substitute a provider double. */
export function setPaymentProviderForTesting(
  replacement: PaymentProvider | null | undefined,
): void {
  provider = replacement;
}
