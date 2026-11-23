"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { policy } from "@/config/policy";
import { startPackagePurchase } from "@/features/billing/service";
import { redirect, redirectToCheckout } from "@/i18n/navigation";
import {
  acceptedSchema,
  emailSchema,
  levelSchema,
  optionalPhoneSchema,
  optionalText,
  personNameSchema,
  requiredText,
  uuidSchema,
} from "@/lib/validation";
import { destroySession } from "@/server/auth/session";
import { assertCan, authenticate, AuthorizationError } from "@/server/authz/guard";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import type { FormState } from "@/ui/form-state";
import { deleteAccount } from "./privacy";
import { archiveStudent, createStudent, inviteStudent, updateStudent } from "./students";

/** The signed-in guardian, or an AuthorizationError that the action turns into a form error. */
async function requireGuardian() {
  const user = await authenticate();
  if (!user.guardianId) throw new AuthorizationError("forbidden");
  assertCan(user, { action: "student_profile.manage", guardianId: user.guardianId });
  return { ...user, guardianId: user.guardianId };
}

async function success(namespace: string, key: string): Promise<FormState> {
  const t = await getTranslations(namespace);
  return { status: "success", message: t(key) };
}

const currentYear = new Date().getUTCFullYear();
const firstName = z.string("required").trim().min(1, "required").max(60, "tooLong");

const studentSchema = z.object({
  firstName,
  level: levelSchema,
  birthYear: z.coerce
    .number("invalidYear")
    .int("invalidYear")
    .min(currentYear - 100, "invalidYear")
    .max(currentYear - 4, "invalidYear"),
  learningNotes: optionalText(1000),
  guardianConsent: acceptedSchema.optional(),
});

export async function createStudentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(studentSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const guardian = await requireGuardian();
    const { guardianConsent, ...input } = parsed.data;
    const result = await createStudent(guardian, input, guardianConsent === "on");
    if (!result.ok) return formError("consentRequired", parsed.values, "guardianConsent");
    revalidatePath("/", "layout");
    return success("account.students", "created");
  } catch (error) {
    return handleActionError(error, "account.student_create_failed", parsed.values);
  }
}

const studentUpdateSchema = z.object({
  studentProfileId: uuidSchema,
  firstName,
  level: levelSchema,
  learningNotes: optionalText(1000),
});

export async function updateStudentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(studentUpdateSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const guardian = await requireGuardian();
    const { studentProfileId, ...input } = parsed.data;
    if (!(await updateStudent(guardian.guardianId, studentProfileId, input))) {
      return formError("notFound", parsed.values);
    }
    revalidatePath("/", "layout");
    return success("account.students", "updated");
  } catch (error) {
    return handleActionError(error, "account.student_update_failed", parsed.values);
  }
}

export async function archiveStudentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(z.object({ studentProfileId: uuidSchema }), formData);
  if (!parsed.ok) return parsed.state;
  try {
    const guardian = await requireGuardian();
    if (!(await archiveStudent(guardian.guardianId, parsed.data.studentProfileId))) {
      return formError("notFound");
    }
    revalidatePath("/", "layout");
    return success("account.students", "archived");
  } catch (error) {
    return handleActionError(error, "account.student_archive_failed");
  }
}

export async function inviteStudentAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(
    z.object({ studentProfileId: uuidSchema, email: emailSchema }),
    formData,
  );
  if (!parsed.ok) return parsed.state;
  try {
    const guardian = await requireGuardian();
    const result = await inviteStudent(guardian, parsed.data.studentProfileId, parsed.data.email);
    if (!result.ok) {
      const t = await getTranslations("account.students.inviteErrors");
      return { status: "error", message: t(result.error), values: parsed.values };
    }
    await dispatchEmails([result.value.emailEventId]);
    revalidatePath("/", "layout");
    return success("account.students", "invited");
  } catch (error) {
    return handleActionError(error, "account.student_invite_failed", parsed.values);
  }
}

const profileSchema = z.object({ fullName: personNameSchema, phone: optionalPhoneSchema });

export async function updateProfileAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(profileSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    await db.update(users).set(parsed.data).where(eq(users.id, user.userId));
    revalidatePath("/", "layout");
    return success("account.settings", "saved");
  } catch (error) {
    return handleActionError(error, "account.profile_update_failed", parsed.values);
  }
}

export async function deleteAccountAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(
    z.object({ password: requiredText(200), confirm: acceptedSchema }),
    formData,
  );
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    assertCan(user, { action: "account.delete", userId: user.userId });
    const result = await deleteAccount(user.userId, parsed.data.password);
    if (!result.ok) {
      const t = await getTranslations("account.settings.deleteErrors");
      return { status: "error", message: t(result.error) };
    }
    await destroySession();
    return redirect({ href: "/", locale: await getLocale() });
  } catch (error) {
    return handleActionError(error, "account.delete_failed");
  }
}

const packageKeys = policy.packages.map((offer) => offer.key) as [
  (typeof policy.packages)[number]["key"],
  ...(typeof policy.packages)[number]["key"][],
];

export async function buyPackageAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(
    z.object({ offerKey: z.enum(packageKeys, "invalidChoice") }),
    formData,
  );
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    if (!user.guardianId) throw new AuthorizationError("forbidden");
    assertCan(user, { action: "billing.pay", guardianId: user.guardianId });

    const [t, locale] = await Promise.all([getTranslations("account.balance"), getLocale()]);
    const result = await startPackagePurchase({
      guardianId: user.guardianId,
      guardianEmail: user.email,
      offerKey: parsed.data.offerKey,
      description: t("checkoutDescription"),
      locale,
    });
    if (!result.ok) return { status: "error", message: t("cardUnavailable") };
    return redirectToCheckout(result.value.checkoutUrl);
  } catch (error) {
    return handleActionError(error, "account.package_purchase_failed");
  }
}
