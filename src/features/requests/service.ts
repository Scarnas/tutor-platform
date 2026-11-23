import { eq } from "drizzle-orm";
import { env } from "@/config/env";
import { db } from "@/server/db/client";
import { requests, subjects } from "@/server/db/schema";
import { queueEmail } from "@/server/email/outbox";
import { absoluteUrl } from "@/server/urls";
import type { RequestInput } from "./schema";

/**
 * Stores a request and queues both notifications in one transaction: a request never exists
 * without its emails, and no email is sent for a request that failed to save.
 */
export async function createRequest(
  input: RequestInput,
  guardianId: string | null,
): Promise<{ requestId: string; emailEventIds: (string | null)[] }> {
  return db.transaction(async (tx) => {
    const [subject] = await tx
      .select({ id: subjects.id })
      .from(subjects)
      .where(eq(subjects.key, input.subject))
      .limit(1);
    if (!subject) throw new Error(`Subject ${input.subject} is missing from the database`);

    const [request] = await tx
      .insert(requests)
      .values({
        guardianId,
        contactName: input.contactName,
        contactEmail: input.contactEmail,
        contactPhone: input.contactPhone,
        subjectId: subject.id,
        level: input.level,
        goal: input.goal,
        format: input.format,
        city: input.format === "online" ? null : input.city,
        scheduleSlots: input.scheduleSlots,
        message: input.message,
        privacyConsentAt: new Date(),
      })
      .returning({ id: requests.id });
    if (!request) throw new Error("Request insert returned no row");

    const emailEventIds = [
      await queueEmail(tx, {
        template: "request_received",
        to: input.contactEmail,
        props: { name: input.contactName, subjectKey: input.subject, level: input.level },
      }),
      await queueEmail(tx, {
        template: "request_received_admin",
        to: env.ADMIN_EMAIL,
        props: {
          subjectKey: input.subject,
          level: input.level,
          contactName: input.contactName,
          url: absoluteUrl({ pathname: "/admin/requests/[id]", params: { id: request.id } }),
        },
      }),
    ];
    return { requestId: request.id, emailEventIds };
  });
}
