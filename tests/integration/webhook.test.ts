import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { POST } from "@/app/api/payments/stripe/webhook/route";
import { getBalanceCents } from "@/features/billing/ledger";
import { executeRefund, handlePaymentEvent } from "@/features/billing/payments";
import { bookLesson } from "@/features/lessons/booking";
import { closeDatabase, db } from "@/server/db/client";
import {
  emailEvents,
  lessons,
  packages,
  payments,
  refunds,
  webhookEvents,
} from "@/server/db/schema";
import { setPaymentProviderForTesting } from "@/server/payments";
import type { PaymentProvider } from "@/server/payments/provider";
import { bookingInput, createGuardian, createTutor, NOW, resetDatabase } from "./fixtures";

const WEBHOOK_SECRET = "whsec_integration";
const refundCalls: string[] = [];

const fakeProvider: PaymentProvider = {
  name: "stripe",
  createCheckout: async ({ paymentId }) => ({
    sessionId: `cs_test_${paymentId}`,
    url: "https://stripe.test",
  }),
  refund: async ({ idempotencyKey }) => {
    refundCalls.push(idempotencyKey);
    return { refundId: `re_${refundCalls.length}` };
  },
  parseWebhook: async () => {
    throw new Error("not used");
  },
};

beforeEach(async () => {
  await resetDatabase();
  refundCalls.length = 0;
  setPaymentProviderForTesting(fakeProvider);
});
afterAll(closeDatabase);

async function cardBooking() {
  const [guardian, tutor] = await Promise.all([createGuardian(), createTutor()]);
  const result = await bookLesson(bookingInput(guardian, tutor, { paymentMethod: "card" }), NOW);
  if (!result.ok) throw new Error(result.error);
  const [payment] = await db
    .select()
    .from(payments)
    .where(eq(payments.lessonId, result.value.lessonId));
  return { guardian, tutor, lessonId: result.value.lessonId, payment: payment! };
}

const completed = (eventId: string, sessionId: string) =>
  ({ kind: "checkout_completed", eventId, sessionId, providerPaymentId: "pi_test_1" }) as const;

describe("handlePaymentEvent", () => {
  it("confirms the lesson, numbers the receipt and queues emails", async () => {
    const { lessonId, payment } = await cardBooking();
    const outcome = await handlePaymentEvent(
      "stripe",
      completed("evt_1", payment.providerSessionId!),
      NOW,
    );

    expect(outcome.status).toBe("processed");
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson).toMatchObject({ status: "confirmed", holdExpiresAt: null });
    const [paid] = await db.select().from(payments).where(eq(payments.id, payment.id));
    expect(paid).toMatchObject({ status: "succeeded", providerPaymentId: "pi_test_1" });
    expect(paid?.invoiceNumber).toMatch(/^TUT-2026-\d{6}$/);

    const templates = (await db.select({ t: emailEvents.template }).from(emailEvents)).map(
      (e) => e.t,
    );
    expect(templates.toSorted()).toEqual(["booking_confirmed", "booking_confirmed", "receipt"]);
  });

  it("applies a redelivered event only once", async () => {
    const { payment } = await cardBooking();
    const event = completed("evt_dup", payment.providerSessionId!);

    const outcomes = await Promise.all([
      handlePaymentEvent("stripe", event, NOW),
      handlePaymentEvent("stripe", event, NOW),
      handlePaymentEvent("stripe", event, NOW),
    ]);
    expect(outcomes.map((o) => o.status).toSorted()).toEqual([
      "duplicate",
      "duplicate",
      "processed",
    ]);
    expect(await db.select().from(webhookEvents)).toHaveLength(1);
    expect(await db.select().from(emailEvents)).toHaveLength(3);
  });

  it("ignores a second, differently numbered event for a payment already settled", async () => {
    const { payment } = await cardBooking();
    await handlePaymentEvent("stripe", completed("evt_a", payment.providerSessionId!), NOW);
    const again = await handlePaymentEvent(
      "stripe",
      completed("evt_b", payment.providerSessionId!),
      NOW,
    );
    expect(again.status).toBe("ignored");
    expect(await db.select().from(emailEvents)).toHaveLength(3);
  });

  it("releases the slot when the checkout expires", async () => {
    const { lessonId, payment } = await cardBooking();
    await handlePaymentEvent("stripe", {
      kind: "checkout_expired",
      eventId: "evt_exp",
      sessionId: payment.providerSessionId!,
    });
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson?.status).toBe("expired");
  });

  it("refunds a payment that arrives after the slot went to someone else", async () => {
    const { tutor, lessonId, payment } = await cardBooking();
    const later = new Date(NOW.getTime() + 3_600_000);
    const rival = await createGuardian({ creditCents: 5000 });
    expect((await bookLesson(bookingInput(rival, tutor), later)).ok).toBe(true);

    const outcome = await handlePaymentEvent(
      "stripe",
      completed("evt_late", payment.providerSessionId!),
      later,
    );
    expect(outcome.refundId).not.toBeNull();
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson?.status).toBe("expired");

    expect(await executeRefund(outcome.refundId!)).toBe("succeeded");
    expect(await executeRefund(outcome.refundId!)).toBe("skipped");
    expect(refundCalls).toEqual([`refund:${outcome.refundId}`]);
    const [refunded] = await db.select().from(payments).where(eq(payments.id, payment.id));
    expect(refunded).toMatchObject({ status: "refunded", refundedCents: 2400 });
    expect(await db.select().from(refunds)).toHaveLength(1);
  });

  it("credits the balance once when a package is paid", async () => {
    const guardian = await createGuardian();
    const [pkg] = await db
      .insert(packages)
      .values({
        guardianId: guardian.guardianId,
        offerKey: "balance-250",
        priceCents: 25000,
        creditCents: 26000,
      })
      .returning();
    await db.insert(payments).values({
      guardianId: guardian.guardianId,
      packageId: pkg!.id,
      provider: "stripe",
      providerSessionId: "cs_pkg",
      amountCents: 25000,
    });

    await handlePaymentEvent("stripe", completed("evt_pkg", "cs_pkg"), NOW);
    await handlePaymentEvent("stripe", completed("evt_pkg", "cs_pkg"), NOW);
    expect(await getBalanceCents(db, guardian.guardianId)).toBe(26000);
  });
});

describe("POST /api/payments/stripe/webhook", () => {
  const stripe = new Stripe("sk_test_integration");

  function signedRequest(payload: object, secret = WEBHOOK_SECRET): Request {
    const body = JSON.stringify(payload);
    const signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret });
    return new Request("http://localhost/api/payments/stripe/webhook", {
      method: "POST",
      body,
      headers: { "stripe-signature": signature },
    });
  }

  const sessionEvent = (sessionId: string) => ({
    id: "evt_route_1",
    object: "event",
    type: "checkout.session.completed",
    data: {
      object: {
        id: sessionId,
        object: "checkout.session",
        payment_status: "paid",
        payment_intent: "pi_route",
      },
    },
  });

  it("rejects a payload signed with the wrong secret and changes nothing", async () => {
    const { lessonId, payment } = await cardBooking();
    setPaymentProviderForTesting(undefined);

    const response = await POST(
      signedRequest(sessionEvent(payment.providerSessionId!), "whsec_wrong"),
    );
    expect(response.status).toBe(400);
    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson?.status).toBe("requested");
  });

  it("rejects a request with no signature header", async () => {
    setPaymentProviderForTesting(undefined);
    const response = await POST(
      new Request("http://localhost/api/payments/stripe/webhook", { method: "POST", body: "{}" }),
    );
    expect(response.status).toBe(400);
  });

  it("accepts a correctly signed event and is idempotent over HTTP", async () => {
    const { lessonId, payment } = await cardBooking();
    setPaymentProviderForTesting(undefined);
    const event = sessionEvent(payment.providerSessionId!);

    const first = await POST(signedRequest(event));
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ received: true, status: "processed" });
    const second = await POST(signedRequest(event));
    expect(await second.json()).toEqual({ received: true, status: "duplicate" });

    const [lesson] = await db.select().from(lessons).where(eq(lessons.id, lessonId));
    expect(lesson?.status).toBe("confirmed");
  });
});
