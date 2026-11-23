"use server";

import { getTranslations } from "next-intl/server";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/request-context";
import type { FormState } from "@/ui/form-state";
import { tutorApplicationSchema } from "./schema";
import { submitTutorApplication } from "./service";

export async function submitTutorApplicationAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(tutorApplicationSchema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    if (!(await consumeRateLimit("register", await clientIp()))) {
      return formError("rateLimited", parsed.values);
    }
    const { emailEventIds } = await submitTutorApplication(parsed.data);
    await dispatchEmails(emailEventIds);
    const t = await getTranslations("public.becomeTutor");
    return { status: "success", message: t("submitted", { email: parsed.data.email }) };
  } catch (error) {
    return handleActionError(error, "applications.submit_failed", parsed.values);
  }
}
