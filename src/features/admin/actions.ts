"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { executeRefund } from "@/features/billing/payments";
import { adjustCredit, requestRefund } from "@/features/billing/service";
import { createPromoCode, PROMO_CODE_PATTERN, setPromoCodeActive } from "@/features/promo/service";
import { moderateReview } from "@/features/reviews/service";
import { reviewTutorPhoto } from "@/features/tutors/photos";
import { optionalText, requiredText, uuidSchema } from "@/lib/validation";
import { authorize } from "@/server/authz/guard";
import type { AdminAction } from "@/server/authz/policy";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import type { FormState } from "@/ui/form-state";
import { setUserSuspended } from "./reports";
import { matchRequest, updateRequest } from "./requests";
import { decideOnTutor } from "./tutors";

async function done(key: string): Promise<FormState> {
  const t = await getTranslations("admin.done");
  revalidatePath("/", "layout");
  return { status: "success", message: t(key) };
}

/** Shared shape of an admin action: validate, authorise as admin, run, report. */
async function adminAction<Schema extends z.ZodType>(
  schema: Schema,
  formData: FormData,
  permission: AdminAction,
  event: string,
  run: (data: z.infer<Schema>, adminUserId: string) => Promise<FormState>,
): Promise<FormState> {
  const parsed = await parseForm(schema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const admin = await authorize({ action: permission });
    return await run(parsed.data, admin.userId);
  } catch (error) {
    return handleActionError(error, event, parsed.values);
  }
}

const tutorDecisionSchema = z
  .object({
    tutorProfileId: uuidSchema,
    decision: z.enum(["approve", "reject", "suspend", "reinstate"]),
    reason: optionalText(1000),
  })
  .refine((value) => value.decision !== "reject" || value.reason !== null, {
    path: ["reason"],
    message: "required",
  });

export async function decideOnTutorAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    tutorDecisionSchema,
    formData,
    "tutor.moderate",
    "admin.tutor_decision_failed",
    async (data, adminUserId) => {
      const emailEventIds = await decideOnTutor({ ...data, adminUserId });
      if (!emailEventIds) return formError("notAllowed");
      await dispatchEmails(emailEventIds);
      return done(`tutor_${data.decision}`);
    },
  );
}

const matchSchema = z.object({ requestId: uuidSchema, tutorProfileId: uuidSchema });

export async function matchRequestAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    matchSchema,
    formData,
    "request.manage",
    "admin.match_failed",
    async (data, adminUserId) => {
      const emailEventIds = await matchRequest({ ...data, adminUserId });
      if (!emailEventIds) return formError("notAllowed");
      await dispatchEmails(emailEventIds);
      return done("request_matched");
    },
  );
}

const requestUpdateSchema = z.object({
  requestId: uuidSchema,
  status: z.preprocess((value) => value || undefined, z.enum(["in_review", "closed"]).optional()),
  adminNote: optionalText(2000),
});

export async function updateRequestAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    requestUpdateSchema,
    formData,
    "request.manage",
    "admin.request_update_failed",
    async (data, adminUserId) => {
      if (!(await updateRequest({ ...data, adminUserId }))) return formError("notFound");
      return done("request_updated");
    },
  );
}

const reviewSchema = z
  .object({
    reviewId: uuidSchema,
    decision: z.enum(["published", "rejected"]),
    reason: optionalText(500),
  })
  .refine((value) => value.decision !== "rejected" || value.reason !== null, {
    path: ["reason"],
    message: "required",
  });

export async function moderateReviewAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    reviewSchema,
    formData,
    "review.moderate",
    "admin.review_failed",
    async (data, adminUserId) => {
      if (!(await moderateReview({ ...data, adminUserId }))) return formError("notAllowed");
      return done(`review_${data.decision}`);
    },
  );
}

/** Euros typed with a comma or a dot, converted to integer cents. */
const eurosToCents = z
  .string("required")
  .trim()
  .regex(/^-?\d{1,5}([.,]\d{1,2})?$/, "invalidNumber")
  .transform((value) => Math.round(Number(value.replace(",", ".")) * 100));

const refundSchema = z.object({
  paymentId: uuidSchema,
  amount: eurosToCents.refine((cents) => cents > 0, "invalidNumber"),
  reason: requiredText(500),
});

export async function refundPaymentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    refundSchema,
    formData,
    "payment.refund",
    "admin.refund_failed",
    async (data, adminUserId) => {
      const result = await requestRefund({
        paymentId: data.paymentId,
        amountCents: data.amount,
        reason: data.reason,
        adminUserId,
      });
      const t = await getTranslations("admin.payments.errors");
      if (!result.ok) return { status: "error", message: t(result.error) };
      const outcome = await executeRefund(result.value.refundId);
      if (outcome === "failed") return { status: "error", message: t("provider_failed") };
      return done("payment_refunded");
    },
  );
}

const creditSchema = z.object({
  guardianId: uuidSchema,
  amount: eurosToCents.refine((cents) => cents !== 0, "invalidNumber"),
  note: requiredText(300),
});

export async function adjustCreditAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    creditSchema,
    formData,
    "credit.adjust",
    "admin.credit_failed",
    async (data, adminUserId) => {
      const result = await adjustCredit({
        guardianId: data.guardianId,
        deltaCents: data.amount,
        note: data.note,
        adminUserId,
      });
      const t = await getTranslations("admin.users.creditErrors");
      if (!result.ok) return { status: "error", message: t(result.error) };
      return done("credit_adjusted");
    },
  );
}

const suspendSchema = z.object({ userId: uuidSchema, suspended: z.enum(["true", "false"]) });

export async function setUserSuspendedAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    suspendSchema,
    formData,
    "user.manage",
    "admin.suspend_failed",
    async (data, adminUserId) => {
      const suspended = data.suspended === "true";
      if (!(await setUserSuspended({ userId: data.userId, suspended, adminUserId }))) {
        return formError("notAllowed");
      }
      return done(suspended ? "user_suspended" : "user_reinstated");
    },
  );
}

const optionalCount = z
  .string()
  .trim()
  .optional()
  .transform((value) => (value ? Number(value) : null))
  .refine((value) => value === null || (Number.isInteger(value) && value > 0), "invalidNumber");

const promoCodeSchema = z
  .object({
    code: requiredText(32)
      .transform((value) => value.toUpperCase())
      .refine((value) => PROMO_CODE_PATTERN.test(value), "invalidPromoCode"),
    kind: z.enum(["percent", "amount"], "invalidChoice"),
    /** Percent, or whole euros, depending on the kind. */
    value: z.coerce.number("invalidNumber").int("invalidNumber").min(1, "invalidNumber"),
    validUntil: z
      .string()
      .optional()
      .transform((value) => (value ? value : null))
      .refine((value) => value === null || z.iso.date().safeParse(value).success, "invalidDate"),
    maxRedemptions: optionalCount,
    perFamilyLimit: z.coerce.number("invalidNumber").int("invalidNumber").min(1, "invalidNumber"),
  })
  .refine((value) => value.kind !== "percent" || value.value <= 100, {
    path: ["value"],
    message: "invalidNumber",
  });

export async function createPromoCodeAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    promoCodeSchema,
    formData,
    "promo.manage",
    "admin.promo_create_failed",
    async (data, adminUserId) => {
      const result = await createPromoCode({
        code: data.code,
        percentOff: data.kind === "percent" ? data.value : null,
        amountOffCents: data.kind === "amount" ? data.value * 100 : null,
        // The code works through the whole of its last day, Vilnius time being close enough
        // to UTC that the end of the UTC day is used.
        validUntil: data.validUntil ? new Date(`${data.validUntil}T23:59:59.999Z`) : null,
        maxRedemptions: data.maxRedemptions,
        perFamilyLimit: data.perFamilyLimit,
        adminUserId,
      });
      if (!result.ok) return formError("promoCodeTaken", undefined, "code");
      return done("promo_created");
    },
  );
}

const promoActiveSchema = z.object({ promoCodeId: uuidSchema, active: z.enum(["true", "false"]) });

export async function setPromoCodeActiveAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    promoActiveSchema,
    formData,
    "promo.manage",
    "admin.promo_toggle_failed",
    async (data, adminUserId) => {
      const active = data.active === "true";
      const changed = await setPromoCodeActive({
        promoCodeId: data.promoCodeId,
        active,
        adminUserId,
      });
      if (!changed) return formError("notAllowed");
      return done(active ? "promo_activated" : "promo_deactivated");
    },
  );
}

const photoReviewSchema = z.object({
  photoId: uuidSchema,
  decision: z.enum(["approve", "reject"]),
});

export async function reviewTutorPhotoAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  return adminAction(
    photoReviewSchema,
    formData,
    "tutor.moderate",
    "admin.photo_review_failed",
    async (data, adminUserId) => {
      if (!(await reviewTutorPhoto({ ...data, adminUserId }))) return formError("notAllowed");
      return done(`photo_${data.decision}`);
    },
  );
}
