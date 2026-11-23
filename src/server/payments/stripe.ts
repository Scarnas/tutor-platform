import Stripe from "stripe";
import { InvalidWebhookSignatureError, type PaymentEvent, type PaymentProvider } from "./provider";

/** Stripe's shortest allowed Checkout lifetime. */
const MIN_SESSION_SECONDS = 30 * 60;

const CHECKOUT_LOCALES = new Set(["lt", "en"]);

export function createStripeProvider(secretKey: string, webhookSecret: string): PaymentProvider {
  const stripe = new Stripe(secretKey);

  return {
    name: "stripe",

    async createCheckout(request) {
      const earliestExpiry = Math.ceil(Date.now() / 1000) + MIN_SESSION_SECONDS + 60;
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          client_reference_id: request.paymentId,
          customer_email: request.customerEmail,
          locale: CHECKOUT_LOCALES.has(request.locale) ? (request.locale as "lt" | "en") : "auto",
          line_items: [
            {
              quantity: 1,
              price_data: {
                currency: request.currency.toLowerCase(),
                unit_amount: request.amountCents,
                product_data: { name: request.description },
              },
            },
          ],
          success_url: request.successUrl,
          cancel_url: request.cancelUrl,
          expires_at: request.expiresAt
            ? Math.max(Math.ceil(request.expiresAt.getTime() / 1000), earliestExpiry)
            : undefined,
          metadata: { paymentId: request.paymentId },
        },
        { idempotencyKey: `checkout:${request.paymentId}` },
      );
      if (!session.url) throw new Error("Stripe returned a Checkout session without a URL");
      return { sessionId: session.id, url: session.url };
    },

    async refund({ providerPaymentId, amountCents, idempotencyKey }) {
      const refund = await stripe.refunds.create(
        { payment_intent: providerPaymentId, amount: amountCents },
        { idempotencyKey },
      );
      return { refundId: refund.id };
    },

    async parseWebhook(rawBody, signature) {
      let event: Stripe.Event;
      try {
        event = await stripe.webhooks.constructEventAsync(rawBody, signature ?? "", webhookSecret);
      } catch {
        throw new InvalidWebhookSignatureError();
      }
      return mapEvent(event);
    },
  };
}

function mapEvent(event: Stripe.Event): PaymentEvent {
  if (
    event.type === "checkout.session.completed" ||
    event.type === "checkout.session.async_payment_succeeded"
  ) {
    const session = event.data.object;
    if (session.payment_status === "paid") {
      const intent = session.payment_intent;
      return {
        kind: "checkout_completed",
        eventId: event.id,
        sessionId: session.id,
        providerPaymentId: typeof intent === "string" ? intent : (intent?.id ?? null),
      };
    }
  }
  if (
    event.type === "checkout.session.expired" ||
    event.type === "checkout.session.async_payment_failed"
  ) {
    return { kind: "checkout_expired", eventId: event.id, sessionId: event.data.object.id };
  }
  return { kind: "ignored", eventId: event.id, type: event.type };
}
