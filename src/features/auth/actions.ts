"use server";

import { getLocale, getTranslations } from "next-intl/server";
import { redirect, redirectToInternalPath } from "@/i18n/navigation";
import { createSession, destroySession } from "@/server/auth/session";
import { HOME_ROUTE } from "@/server/authz/policy";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { consumeRateLimit } from "@/server/rate-limit";
import { clientIp } from "@/server/request-context";
import type { FormState } from "@/ui/form-state";
import {
  acceptInviteSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "./schemas";
import {
  authenticateWithPassword,
  registerGuardian,
  requestPasswordReset,
  setPasswordWithToken,
  verifyEmail,
} from "./service";

export async function loginAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = await parseForm(loginSchema, formData);
  if (!parsed.ok) return parsed.state;
  const { email, password, next } = parsed.data;

  try {
    const [ipAllowed, emailAllowed] = await Promise.all([
      consumeRateLimit("login", await clientIp()),
      consumeRateLimit("login", email),
    ]);
    if (!ipAllowed || !emailAllowed) return formError("rateLimited", parsed.values);

    const result = await authenticateWithPassword(email, password);
    const t = await getTranslations("auth.login");
    if (result.status === "invalid") {
      return { status: "error", message: t("invalid"), values: parsed.values };
    }
    if (result.status === "unverified") {
      await dispatchEmails([result.emailEventId]);
      return { status: "error", message: t("unverified"), values: parsed.values };
    }

    await createSession(result.userId);
    if (next) redirectToInternalPath(next);
    return redirect({ href: HOME_ROUTE[result.role], locale: await getLocale() });
  } catch (error) {
    return handleActionError(error, "auth.login_failed", parsed.values);
  }
}

export async function registerAction(_previous: FormState, formData: FormData): Promise<FormState> {
  const parsed = await parseForm(registerSchema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    if (!(await consumeRateLimit("register", await clientIp()))) {
      return formError("rateLimited", parsed.values);
    }
    const { emailEventId } = await registerGuardian(parsed.data);
    await dispatchEmails([emailEventId]);
    const t = await getTranslations("auth.register");
    return { status: "success", message: t("checkInbox", { email: parsed.data.email }) };
  } catch (error) {
    return handleActionError(error, "auth.register_failed", parsed.values);
  }
}

export async function forgotPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(forgotPasswordSchema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    const [ipAllowed, emailAllowed] = await Promise.all([
      consumeRateLimit("passwordReset", await clientIp()),
      consumeRateLimit("passwordReset", parsed.data.email),
    ]);
    if (!ipAllowed || !emailAllowed) return formError("rateLimited", parsed.values);

    await dispatchEmails([await requestPasswordReset(parsed.data.email)]);
    const t = await getTranslations("auth.forgot");
    return { status: "success", message: t("sent") };
  } catch (error) {
    return handleActionError(error, "auth.forgot_failed", parsed.values);
  }
}

async function setPasswordAction(
  kind: "password_reset" | "student_invite",
  schema: typeof resetPasswordSchema,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(schema, formData);
  if (!parsed.ok) return parsed.state;

  try {
    const user = await setPasswordWithToken({ ...parsed.data, kind });
    if (!user) {
      const t = await getTranslations("auth.reset");
      return { status: "error", message: t("expired") };
    }
    await createSession(user.userId);
    return redirect({ href: HOME_ROUTE[user.role], locale: await getLocale() });
  } catch (error) {
    return handleActionError(error, "auth.set_password_failed");
  }
}

export async function resetPasswordAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return setPasswordAction("password_reset", resetPasswordSchema, formData);
}

export async function acceptInviteAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return setPasswordAction("student_invite", acceptInviteSchema, formData);
}

export async function verifyEmailAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(verifyEmailSchema, formData);
  const t = await getTranslations("auth.verify");
  if (!parsed.ok) return { status: "error", message: t("expired") };

  try {
    const user = await verifyEmail(parsed.data.token);
    if (!user) return { status: "error", message: t("expired") };
    await createSession(user.userId);
    return redirect({ href: HOME_ROUTE[user.role], locale: await getLocale() });
  } catch (error) {
    return handleActionError(error, "auth.verify_failed");
  }
}

export async function logoutAction(): Promise<void> {
  await destroySession();
  redirect({ href: "/", locale: await getLocale() });
}
