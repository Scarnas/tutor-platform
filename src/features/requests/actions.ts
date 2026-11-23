"use server";

import { getLocale } from "next-intl/server";
import { redirect } from "@/i18n/navigation";
import { getSessionUser } from "@/server/auth/session";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/request-context";
import type { FormState } from "@/ui/form-state";
import { requestSchema } from "./schema";
import { createRequest } from "./service";

export async function submitRequestAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(requestSchema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    if (!(await consumeRateLimit("publicForm", await clientIp()))) {
      return formError("rateLimited", parsed.values);
    }
    const user = await getSessionUser();
    const { emailEventIds } = await createRequest(parsed.data, user?.guardianId ?? null);
    await dispatchEmails(emailEventIds);
    return redirect({ href: "/request/sent", locale: await getLocale() });
  } catch (error) {
    return handleActionError(error, "requests.create_failed", parsed.values);
  }
}
