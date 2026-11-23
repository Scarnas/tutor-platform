import { and, eq, lt } from "drizzle-orm";
import { defaultLocale } from "@/content/routes";
import { db, type Executor } from "@/server/db/client";
import { emailEvents, users } from "@/server/db/schema";
import { logger } from "@/server/logger";
import { getEmailProvider } from "./provider";
import { renderEmail } from "./render";
import { isEmailTemplateName, type EmailProps, type EmailTemplateName } from "./templates";

export type QueuedEmail<Name extends EmailTemplateName = EmailTemplateName> = {
  template: Name;
  to: string;
  props: EmailProps<Name>;
  userId?: string | null;
  /** A second email with the same key is silently skipped. */
  dedupeKey?: string;
};

/**
 * Records an email to send. Call it inside the transaction that makes the change the email is
 * about: the email then exists exactly when the change committed. Returns the row id, or null
 * when the dedupe key was already used.
 */
export async function queueEmail<Name extends EmailTemplateName>(
  executor: Executor,
  email: QueuedEmail<Name>,
): Promise<string | null> {
  const [row] = await executor
    .insert(emailEvents)
    .values({
      template: email.template,
      toEmail: email.to,
      userId: email.userId ?? null,
      payload: email.props as Record<string, unknown>,
      dedupeKey: email.dedupeKey ?? null,
    })
    .onConflictDoNothing({ target: emailEvents.dedupeKey })
    .returning({ id: emailEvents.id });
  return row?.id ?? null;
}

/** Renders and sends one queued email. Safe to call twice: only a queued row is sent. */
export async function deliverEmail(emailEventId: string): Promise<void> {
  const [event] = await db
    .select({
      id: emailEvents.id,
      template: emailEvents.template,
      toEmail: emailEvents.toEmail,
      payload: emailEvents.payload,
      locale: users.locale,
    })
    .from(emailEvents)
    .leftJoin(users, eq(users.id, emailEvents.userId))
    .where(and(eq(emailEvents.id, emailEventId), eq(emailEvents.status, "queued")))
    .limit(1);
  if (!event) return;

  try {
    if (!isEmailTemplateName(event.template)) {
      throw new Error(`Unknown email template: ${event.template}`);
    }
    const message = await renderEmail(
      event.template,
      event.payload,
      event.toEmail,
      event.locale ?? defaultLocale,
    );
    const { messageId } = await getEmailProvider().send(message);
    await db
      .update(emailEvents)
      .set({ status: "sent", providerMessageId: messageId, sentAt: new Date(), error: null })
      .where(eq(emailEvents.id, event.id));
  } catch (error) {
    await db
      .update(emailEvents)
      .set({ error: error instanceof Error ? error.name : "UnknownError" })
      .where(eq(emailEvents.id, event.id));
    logger.error("email.delivery_failed", error, {
      emailEventId: event.id,
      template: event.template,
    });
    throw error;
  }
}

/** Ids of emails still queued after `olderThan`, for the sweep that retries missed sends. */
export async function findStuckEmails(olderThan: Date, limit = 100): Promise<string[]> {
  const rows = await db
    .select({ id: emailEvents.id })
    .from(emailEvents)
    .where(and(eq(emailEvents.status, "queued"), lt(emailEvents.createdAt, olderThan)))
    .limit(limit);
  return rows.map((row) => row.id);
}

export async function markEmailFailed(emailEventId: string): Promise<void> {
  await db
    .update(emailEvents)
    .set({ status: "failed" })
    .where(and(eq(emailEvents.id, emailEventId), eq(emailEvents.status, "queued")));
}
