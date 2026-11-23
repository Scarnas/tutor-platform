"use server";

import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { env } from "@/config/env";
import { emailSchema, personNameSchema, requiredText } from "@/lib/validation";
import { db } from "@/server/db/client";
import { queueEmail } from "@/server/email/outbox";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/request-context";
import type { FormState } from "@/ui/form-state";

const contactSchema = z.object({
  name: personNameSchema,
  email: emailSchema,
  message: requiredText(3000),
});

/** Forwards a contact form message to the agency inbox, with the sender as reply-to. */
export async function sendContactMessageAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(contactSchema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    if (!(await consumeRateLimit("publicForm", await clientIp()))) {
      return formError("rateLimited", parsed.values);
    }
    const { name, email, message } = parsed.data;
    const emailEventId = await queueEmail(db, {
      template: "contact_message",
      to: env.ADMIN_EMAIL,
      props: { fromName: name, fromEmail: email, message },
    });
    await dispatchEmails([emailEventId]);
    const t = await getTranslations("public.contact");
    return { status: "success", message: t("sent") };
  } catch (error) {
    return handleActionError(error, "contact.send_failed", parsed.values);
  }
}
