import { executeRefund, handlePaymentEvent } from "@/features/billing/payments";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { logger } from "@/server/logger";
import { getPaymentProvider } from "@/server/payments";
import { InvalidWebhookSignatureError } from "@/server/payments/provider";

/**
 * Stripe webhook endpoint. The signature is verified against the raw body before anything is
 * read from it. Handling is idempotent, so Stripe's retries are safe; a 5xx asks for a retry.
 */
export async function POST(request: Request): Promise<Response> {
  const provider = getPaymentProvider();
  if (!provider) return new Response("Payments are not configured", { status: 503 });

  const rawBody = await request.text();
  let event;
  try {
    event = await provider.parseWebhook(rawBody, request.headers.get("stripe-signature"));
  } catch (error) {
    if (error instanceof InvalidWebhookSignatureError) {
      return new Response("Invalid signature", { status: 400 });
    }
    throw error;
  }

  try {
    const outcome = await handlePaymentEvent(provider.name, event);
    await dispatchEmails(outcome.emailEventIds);
    if (outcome.refundId) await executeRefund(outcome.refundId);
    return Response.json({ received: true, status: outcome.status });
  } catch (error) {
    logger.error("payments.webhook_failed", error, { eventId: event.eventId });
    return new Response("Webhook handling failed", { status: 500 });
  }
}
