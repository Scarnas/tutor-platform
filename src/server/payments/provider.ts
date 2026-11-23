/**
 * The seam between the app and a payment service. Stripe implements it today; Paysera or
 * Montonio can be added by implementing the same four methods and registering in index.ts.
 */
export type CheckoutRequest = {
  /** Our payment row id. Returned to us in the webhook so the event can be matched. */
  paymentId: string;
  amountCents: number;
  currency: string;
  description: string;
  customerEmail: string;
  successUrl: string;
  cancelUrl: string;
  /** The checkout page stops accepting payment after this instant. */
  expiresAt?: Date;
  locale: string;
};

export type CheckoutSession = { sessionId: string; url: string };

export type PaymentEvent =
  | {
      kind: "checkout_completed";
      eventId: string;
      sessionId: string;
      providerPaymentId: string | null;
    }
  | { kind: "checkout_expired"; eventId: string; sessionId: string }
  /** A valid event this app does not act on. Acknowledged so the provider stops retrying. */
  | { kind: "ignored"; eventId: string; type: string };

export class InvalidWebhookSignatureError extends Error {
  constructor() {
    super("Webhook signature verification failed");
    this.name = "InvalidWebhookSignatureError";
  }
}

export interface PaymentProvider {
  readonly name: "stripe";
  createCheckout(request: CheckoutRequest): Promise<CheckoutSession>;
  refund(input: {
    providerPaymentId: string;
    amountCents: number;
    /** Makes a retried refund call safe: the provider performs it at most once. */
    idempotencyKey: string;
  }): Promise<{ refundId: string }>;
  /** Verifies the signature and maps the payload. Throws InvalidWebhookSignatureError. */
  parseWebhook(rawBody: string, signature: string | null): Promise<PaymentEvent>;
}
