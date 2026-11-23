import "server-only";
import { getTranslations } from "next-intl/server";
import type { z } from "zod";
import { policy } from "@/config/policy";
import { AuthorizationError } from "@/server/authz/guard";
import { logger } from "@/server/logger";
import type { FormState } from "@/ui/form-state";

type FormObject = Record<string, string | string[]>;

/** Field names ending in "[]" collect every submitted value; all others keep the last one. */
export function formDataToObject(formData: FormData): FormObject {
  const result: FormObject = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$ACTION")) continue;
    const values = formData
      .getAll(key)
      .filter((value): value is string => typeof value === "string");
    if (key.endsWith("[]")) result[key.slice(0, -2)] = values;
    else result[key] = values.at(-1) ?? "";
  }
  return result;
}

/** Values to hand back to the form after an error. Secrets are never echoed. */
function echoValues(input: FormObject): Record<string, string> {
  const values: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    if (/password/i.test(key)) continue;
    values[key] = Array.isArray(value) ? value.join(",") : value;
  }
  return values;
}

type ParseResult<Output> =
  { ok: true; data: Output; values: Record<string, string> } | { ok: false; state: FormState };

/** Validates submitted form data and turns issues into Lithuanian messages per field. */
export async function parseForm<Schema extends z.ZodType>(
  schema: Schema,
  formData: FormData,
): Promise<ParseResult<z.infer<Schema>>> {
  const input = formDataToObject(formData);
  const values = echoValues(input);
  const result = schema.safeParse(input);
  if (result.success) return { ok: true, data: result.data, values };

  const t = await getTranslations("errors");
  const params = {
    min: policy.auth.minPasswordLength,
    minRate: policy.pricing.minHourlyRateCents / 100,
    maxRate: policy.pricing.maxHourlyRateCents / 100,
  };
  const fieldErrors: Record<string, string> = {};
  for (const issue of result.error.issues) {
    const field = String(issue.path[0] ?? "form");
    fieldErrors[field] ??= t.has(issue.message) ? t(issue.message, params) : t("required");
  }
  return { ok: false, state: { status: "error", message: t("form"), fieldErrors, values } };
}

export async function formError(
  key: string,
  values?: Record<string, string>,
  field?: string,
): Promise<FormState> {
  const t = await getTranslations("errors");
  const message = t.has(key) ? t(key) : t("unexpected");
  return field
    ? { status: "error", fieldErrors: { [field]: message }, values }
    : { status: "error", message, values };
}

/**
 * Turns anything a server action throws into a safe form state. Redirects and not-found
 * signals are rethrown so Next can handle them; the raw error is logged, never shown.
 */
export async function handleActionError(
  error: unknown,
  event: string,
  values?: Record<string, string>,
): Promise<FormState> {
  if (isNextControlFlow(error)) throw error;
  if (error instanceof AuthorizationError) return formError("notAllowed", values);
  logger.error(event, error);
  return formError("unexpected", values);
}

function isNextControlFlow(error: unknown): boolean {
  if (typeof error !== "object" || error === null || !("digest" in error)) return false;
  const digest = String((error as { digest: unknown }).digest);
  return digest.startsWith("NEXT_REDIRECT") || digest.startsWith("NEXT_HTTP_ERROR_FALLBACK");
}
