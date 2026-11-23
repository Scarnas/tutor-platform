"use server";

import { eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { getLocale, getTranslations } from "next-intl/server";
import { z } from "zod";
import { policy } from "@/config/policy";
import { executeRefund } from "@/features/billing/payments";
import { createReview } from "@/features/reviews/service";
import { redirect, redirectToCheckout } from "@/i18n/navigation";
import { formatDate, formatPrice } from "@/lib/format";
import { optionalText, requiredText, uuidSchema } from "@/lib/validation";
import { assertCan, authenticate, AuthorizationError } from "@/server/authz/guard";
import type { SessionUser } from "@/server/auth/session";
import { db } from "@/server/db/client";
import { lessons } from "@/server/db/schema";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { dispatchEmails } from "@/server/jobs/dispatch";
import { consumeRateLimit } from "@/server/rate-limit";
import type { FormState } from "@/ui/form-state";
import { bookLesson } from "./booking";
import { cancelLesson, closeLesson, rescheduleLesson, saveLessonNote } from "./changes";
import { listRemainingSeriesLessons } from "./series";

const durations = policy.booking.lessonDurationsMinutes;
const startsAtSchema = z.iso.datetime("invalidChoice").transform((value) => new Date(value));

const bookingSchema = z.object({
  tutorSlug: requiredText(120),
  studentProfileId: uuidSchema,
  subjectId: uuidSchema,
  durationMinutes: z.coerce
    .number("invalidChoice")
    .refine((value) => durations.some((d) => d === value), "invalidChoice"),
  format: z.enum(["online", "in_person"], "invalidChoice"),
  startsAt: startsAtSchema,
  paymentMethod: z.enum(["card", "credit"], "invalidChoice"),
  promoCode: optionalText(40),
  weeks: z.coerce
    .number("invalidChoice")
    .int("invalidChoice")
    .min(1, "invalidChoice")
    .max(policy.booking.maxSeriesWeeks, "invalidChoice")
    .default(1),
});

export async function bookLessonAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(bookingSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    if (!user.guardianId) throw new AuthorizationError("forbidden");
    assertCan(user, { action: "lesson.book", guardianId: user.guardianId });

    const [t, locale] = await Promise.all([getTranslations("booking"), getLocale()]);
    if (parsed.data.promoCode && !(await consumeRateLimit("promoCode", user.userId))) {
      return { status: "error", message: t("errors.promo_invalid"), values: parsed.values };
    }
    const result = await bookLesson({
      ...parsed.data,
      guardianId: user.guardianId,
      guardianEmail: user.email,
      locale,
      checkoutDescription: t("checkoutDescription"),
    });
    if (!result.ok) {
      const dates = (result.unavailable ?? []).map((date) => formatDate(date, locale)).join(", ");
      const message =
        result.error === "series_unavailable" && dates
          ? t("errors.series_unavailable_dates", { dates })
          : t(`errors.${result.error}`);
      return { status: "error", message, values: parsed.values };
    }

    await dispatchEmails(result.value.emailEventIds);
    revalidatePath("/", "layout");
    if (result.value.checkoutUrl) return redirectToCheckout(result.value.checkoutUrl);
    return redirect({
      href: {
        pathname: "/account/lessons/[id]",
        params: { id: result.value.lessonId },
        query: { rezervuota: "1" },
      },
      locale,
    });
  } catch (error) {
    return handleActionError(error, "lessons.book_failed", parsed.values);
  }
}

/** Loads the parties of a lesson so the permission check can be made against them. */
async function lessonParties(lessonId: string) {
  const [lesson] = await db
    .select({
      guardianId: lessons.guardianId,
      tutorProfileId: lessons.tutorProfileId,
      studentProfileId: lessons.studentProfileId,
    })
    .from(lessons)
    .where(eq(lessons.id, lessonId))
    .limit(1);
  return lesson ?? null;
}

const cancellationActor = (user: SessionUser) =>
  user.role === "admin" ? "admin" : user.role === "tutor" ? "tutor" : "guardian";

const cancelSchema = z.object({ lessonId: uuidSchema, reason: optionalText(500) });

export async function cancelLessonAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(cancelSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const lesson = await lessonParties(parsed.data.lessonId);
    if (!lesson) return formError("notFound");
    assertCan(user, { action: "lesson.cancel", lesson });

    const result = await cancelLesson({
      lessonId: parsed.data.lessonId,
      actor: cancellationActor(user),
      actorUserId: user.userId,
      reason: parsed.data.reason,
    });
    const t = await getTranslations("booking.cancel");
    if (!result.ok) return { status: "error", message: t(`errors.${result.error}`) };

    await dispatchEmails(result.value.emailEventIds);
    if (result.value.refundId) await executeRefund(result.value.refundId);
    revalidatePath("/", "layout");
    return { status: "success", message: t("done") };
  } catch (error) {
    return handleActionError(error, "lessons.cancel_failed", parsed.values);
  }
}

const cancelSeriesSchema = z.object({ seriesId: uuidSchema });

/**
 * Cancels every lesson of a series that is still ahead. Each one is settled on its own terms,
 * so a lesson inside the late window keeps its fee while the later ones are refunded in full.
 */
export async function cancelSeriesAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(cancelSeriesSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const remaining = await listRemainingSeriesLessons(parsed.data.seriesId, new Date());
    if (remaining.length === 0) return formError("notFound");
    for (const lesson of remaining) assertCan(user, { action: "lesson.cancel", lesson });

    let cancelled = 0;
    let refundCents = 0;
    for (const lesson of remaining) {
      const result = await cancelLesson({
        lessonId: lesson.id,
        actor: cancellationActor(user),
        actorUserId: user.userId,
        reason: null,
      });
      if (!result.ok) continue;
      cancelled += 1;
      refundCents += result.value.refundCents;
      await dispatchEmails(result.value.emailEventIds);
      if (result.value.refundId) await executeRefund(result.value.refundId);
    }
    revalidatePath("/", "layout");
    const [t, locale] = await Promise.all([getTranslations("booking.series"), getLocale()]);
    return {
      status: "success",
      message: t("cancelled", { count: cancelled, amount: formatPrice(refundCents, locale) }),
    };
  } catch (error) {
    return handleActionError(error, "lessons.cancel_series_failed");
  }
}

const rescheduleSchema = z.object({ lessonId: uuidSchema, startsAt: startsAtSchema });

export async function rescheduleLessonAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(rescheduleSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const lesson = await lessonParties(parsed.data.lessonId);
    if (!lesson) return formError("notFound");
    assertCan(user, { action: "lesson.reschedule", lesson });

    const result = await rescheduleLesson({
      ...parsed.data,
      actor: user.role === "admin" ? "admin" : "guardian",
    });
    const t = await getTranslations("booking.reschedule");
    if (!result.ok) return { status: "error", message: t(`errors.${result.error}`) };

    await dispatchEmails(result.value.emailEventIds);
    revalidatePath("/", "layout");
    return { status: "success", message: t("done") };
  } catch (error) {
    return handleActionError(error, "lessons.reschedule_failed");
  }
}

const closeSchema = z.object({ lessonId: uuidSchema, outcome: z.enum(["completed", "no_show"]) });

export async function closeLessonAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(closeSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const lesson = await lessonParties(parsed.data.lessonId);
    if (!lesson) return formError("notFound");
    assertCan(user, { action: "lesson.close", lesson });

    const result = await closeLesson({
      ...parsed.data,
      actor: { userId: user.userId, isAdmin: user.role === "admin" },
    });
    const t = await getTranslations("teach.lesson");
    if (!result.ok) return { status: "error", message: t(`closeErrors.${result.error}`) };
    revalidatePath("/", "layout");
    return {
      status: "success",
      message: t(parsed.data.outcome === "completed" ? "completedDone" : "noShowDone"),
    };
  } catch (error) {
    return handleActionError(error, "lessons.close_failed");
  }
}

const noteSchema = z.object({
  lessonId: uuidSchema,
  body: requiredText(4000),
  homework: optionalText(2000),
  sharedWithFamily: z.literal("on").optional(),
});

export async function saveLessonNoteAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(noteSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const lesson = await lessonParties(parsed.data.lessonId);
    if (!lesson) return formError("notFound", parsed.values);
    assertCan(user, { action: "lesson_note.write", lesson });

    const { sharedWithFamily, ...note } = parsed.data;
    await saveLessonNote({
      ...note,
      authorUserId: user.userId,
      sharedWithFamily: sharedWithFamily === "on",
    });
    revalidatePath("/", "layout");
    const t = await getTranslations("teach.lesson");
    return { status: "success", message: t("noteSaved") };
  } catch (error) {
    return handleActionError(error, "lessons.note_failed", parsed.values);
  }
}

const reviewSchema = z.object({
  lessonId: uuidSchema,
  rating: z.coerce
    .number("invalidChoice")
    .int("invalidChoice")
    .min(1, "invalidChoice")
    .max(5, "invalidChoice"),
  body: requiredText(1500),
});

export async function createReviewAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(reviewSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const user = await authenticate();
    const lesson = await lessonParties(parsed.data.lessonId);
    if (!lesson) return formError("notFound", parsed.values);
    assertCan(user, { action: "review.create", lesson });

    const result = await createReview({ ...parsed.data, authorUserId: user.userId });
    const t = await getTranslations("account.review");
    if (!result.ok)
      return { status: "error", message: t(`errors.${result.error}`), values: parsed.values };
    revalidatePath("/", "layout");
    return { status: "success", message: t("submitted") };
  } catch (error) {
    return handleActionError(error, "reviews.create_failed", parsed.values);
  }
}
