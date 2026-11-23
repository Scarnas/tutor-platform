import { z } from "zod";
import { policy } from "@/config/policy";

/**
 * Shared field schemas. Error messages are keys in messages/<locale>/errors.json; they are
 * translated where the form state is built (src/server/forms.ts).
 */

/** Accepts the ways people write Lithuanian numbers and returns +370XXXXXXXX, or null. */
export function normalizeLithuanianPhone(input: string): string | null {
  const digits = input.replace(/[\s\-().]/g, "");
  const national =
    /^\+370(\d{8})$/.exec(digits)?.[1] ??
    /^00370(\d{8})$/.exec(digits)?.[1] ??
    /^370(\d{8})$/.exec(digits)?.[1] ??
    /^[80](\d{8})$/.exec(digits)?.[1] ??
    null;
  return national ? `+370${national}` : null;
}

export const emailSchema = z
  .string("required")
  .trim()
  .min(1, "required")
  .max(254, "tooLong")
  .toLowerCase()
  .pipe(z.email("invalidEmail"));

export const phoneSchema = z
  .string("required")
  .trim()
  .min(1, "required")
  .transform((value, context) => {
    const normalized = normalizeLithuanianPhone(value);
    if (!normalized) {
      context.addIssue({ code: "custom", message: "invalidPhone" });
      return z.NEVER;
    }
    return normalized;
  });

export const optionalPhoneSchema = z
  .string()
  .trim()
  .optional()
  .transform((value, context) => {
    if (!value) return null;
    const normalized = normalizeLithuanianPhone(value);
    if (!normalized) {
      context.addIssue({ code: "custom", message: "invalidPhone" });
      return z.NEVER;
    }
    return normalized;
  });

export const passwordSchema = z
  .string("required")
  .min(policy.auth.minPasswordLength, "passwordTooShort")
  .max(200, "tooLong");

export const personNameSchema = z.string("required").trim().min(2, "required").max(120, "tooLong");

export const requiredText = (max: number) =>
  z.string("required").trim().min(1, "required").max(max, "tooLong");

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .optional()
    .transform((value) => (value ? value : null));

/** A checkbox that must be ticked. */
export const acceptedSchema = z.literal("on", "consentRequired");

export const levelSchema = z.coerce
  .number("invalidChoice")
  .int("invalidChoice")
  .min(1, "invalidChoice")
  .max(13, "invalidChoice");

export const uuidSchema = z.uuid("invalidChoice");
