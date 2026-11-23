"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { policy } from "@/config/policy";
import { TUTOR_LANGUAGES } from "@/content/subjects";
import { RULE_WEEKS } from "@/domain/availability";
import { EXAM_TRACKS } from "@/domain/levels";
import { hourlyRateEurosSchema } from "@/features/applications/schema";
import { levelSchema, optionalText, requiredText, uuidSchema } from "@/lib/validation";
import { assertCan, authenticate, AuthorizationError } from "@/server/authz/guard";
import { deleteTutorPhotos, uploadTutorPhoto } from "@/features/tutors/photos";
import { db } from "@/server/db/client";
import { formError, handleActionError, parseForm } from "@/server/forms";
import { MAX_UPLOAD_BYTES } from "@/server/images";
import type { FormState } from "@/ui/form-state";
import {
  addException,
  removeException,
  replaceOffers,
  replaceRules,
  resubmitApplication,
  updateTutorProfile,
  type OfferInput,
} from "./service";

async function requireTutor() {
  const user = await authenticate();
  if (!user.tutorProfileId) throw new AuthorizationError("forbidden");
  assertCan(user, { action: "availability.manage", tutorProfileId: user.tutorProfileId });
  return { ...user, tutorProfileId: user.tutorProfileId };
}

async function saved(key: string): Promise<FormState> {
  const t = await getTranslations("teach");
  revalidatePath("/", "layout");
  return { status: "success", message: t(key) };
}

const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** "16:30" to 990. "00:00" as an end time means midnight at the end of the day. */
function toMinute(value: string, isEnd: boolean): number | null {
  const match = TIME.exec(value);
  if (!match) return null;
  const minute = Number(match[1]) * 60 + Number(match[2]);
  return isEnd && minute === 0 ? 1440 : minute;
}

/**
 * The weekly editor submits parallel arrays: weekday[], start[], end[] and weeks[], one entry per
 * row.
 * Rows with both times empty are ignored, so unused rows need no cleanup in the browser.
 */
const rulesSchema = z.object({
  weekday: z.array(z.string()).default([]),
  start: z.array(z.string()).default([]),
  end: z.array(z.string()).default([]),
  weeks: z.array(z.enum(RULE_WEEKS)).default([]),
});

export async function saveRulesAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(rulesSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const tutor = await requireTutor();
    const t = await getTranslations("teach.availability.errors");
    const rules = [];
    for (const [index, weekday] of parsed.data.weekday.entries()) {
      const start = parsed.data.start[index] ?? "";
      const end = parsed.data.end[index] ?? "";
      if (!start && !end) continue;
      const startMinute = toMinute(start, false);
      const endMinute = toMinute(end, true);
      if (startMinute === null || endMinute === null)
        return { status: "error", message: t("invalid_range") };
      const weeks = parsed.data.weeks[index] ?? "every";
      rules.push({ weekday: Number(weekday), startMinute, endMinute, weeks });
    }
    const result = await replaceRules(tutor.tutorProfileId, rules);
    if (!result.ok) return { status: "error", message: t(result.error) };
    return saved("availability.saved");
  } catch (error) {
    return handleActionError(error, "teach.rules_failed");
  }
}

const exceptionSchema = z
  .object({
    date: z.iso.date("invalidDate"),
    kind: z.enum(["unavailable", "extra"], "invalidChoice"),
    start: z.string().optional(),
    end: z.string().optional(),
  })
  .transform((value, context) => {
    const wholeDay = !value.start && !value.end;
    if (wholeDay && value.kind === "unavailable") {
      return { date: value.date, kind: value.kind, startMinute: null, endMinute: null };
    }
    const startMinute = toMinute(value.start ?? "", false);
    const endMinute = toMinute(value.end ?? "", true);
    if (startMinute === null || endMinute === null || startMinute >= endMinute) {
      context.addIssue({ code: "custom", path: ["end"], message: "invalidTimeRange" });
      return z.NEVER;
    }
    return { date: value.date, kind: value.kind, startMinute, endMinute };
  });

export async function addExceptionAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(exceptionSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const tutor = await requireTutor();
    await addException({ tutorProfileId: tutor.tutorProfileId, ...parsed.data });
    return saved("availability.exceptionAdded");
  } catch (error) {
    return handleActionError(error, "teach.exception_failed", parsed.values);
  }
}

export async function removeExceptionAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(z.object({ exceptionId: uuidSchema }), formData);
  if (!parsed.ok) return parsed.state;
  try {
    const tutor = await requireTutor();
    await removeException(tutor.tutorProfileId, parsed.data.exceptionId);
    return saved("availability.exceptionRemoved");
  } catch (error) {
    return handleActionError(error, "teach.exception_remove_failed");
  }
}

const profileSchema = z
  .object({
    headline: requiredText(140),
    bio: requiredText(3000),
    education: requiredText(1500),
    languages: z.array(z.enum(TUTOR_LANGUAGES), "selectAtLeastOne").min(1, "selectAtLeastOne"),
    offersOnline: z.literal("on").optional(),
    offersInPerson: z.literal("on").optional(),
    city: optionalText(80),
    meetingUrl: z
      .union([z.literal(""), z.url({ protocol: /^https$/, message: "invalidUrl" })])
      .optional()
      .transform((value) => value || null),
  })
  .refine((value) => value.offersOnline || value.offersInPerson, {
    path: ["offersOnline"],
    message: "selectAtLeastOne",
  })
  .refine((value) => !value.offersInPerson || value.city !== null, {
    path: ["city"],
    message: "required",
  });

export async function updateTutorProfileAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(profileSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const tutor = await requireTutor();
    const { offersOnline, offersInPerson, ...rest } = parsed.data;
    await updateTutorProfile(tutor.tutorProfileId, {
      ...rest,
      offersOnline: offersOnline === "on",
      offersInPerson: offersInPerson === "on",
    });
    return saved("profile.saved");
  } catch (error) {
    return handleActionError(error, "teach.profile_failed", parsed.values);
  }
}

/** One row per subject in the catalogue; a subject is offered when its box is ticked. */
const offersSchema = z.object({
  subjectId: z.array(uuidSchema).default([]),
  enabled: z.array(z.string()).default([]),
  minLevel: z.array(z.string()).default([]),
  maxLevel: z.array(z.string()).default([]),
  hourlyRate: z.array(z.string()).default([]),
  examTracks: z.array(z.string()).default([]),
});

const offerRow = z
  .object({ minLevel: levelSchema, maxLevel: levelSchema, hourlyRate: hourlyRateEurosSchema })
  .refine((value) => value.minLevel <= value.maxLevel);

export async function saveOffersAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  const parsed = await parseForm(offersSchema, formData);
  if (!parsed.ok) return parsed.state;
  try {
    const tutor = await requireTutor();
    const t = await getTranslations("teach.profile.offerErrors");
    const { subjectId, enabled, minLevel, maxLevel, hourlyRate, examTracks } = parsed.data;

    const offers: OfferInput[] = [];
    for (const [index, id] of subjectId.entries()) {
      if (!enabled.includes(id)) continue;
      const row = offerRow.safeParse({
        minLevel: minLevel[index],
        maxLevel: maxLevel[index],
        hourlyRate: hourlyRate[index],
      });
      if (!row.success) {
        return {
          status: "error",
          message: t("invalidRow", {
            minRate: policy.pricing.minHourlyRateCents / 100,
            maxRate: policy.pricing.maxHourlyRateCents / 100,
          }),
        };
      }
      offers.push({
        subjectId: id,
        minLevel: row.data.minLevel,
        maxLevel: row.data.maxLevel,
        hourlyRateCents: row.data.hourlyRate * 100,
        examTracks: EXAM_TRACKS.filter((track) => examTracks.includes(`${id}:${track}`)),
      });
    }
    if (offers.length === 0) return { status: "error", message: t("none") };
    await replaceOffers(tutor.tutorProfileId, offers);
    return saved("profile.offersSaved");
  } catch (error) {
    return handleActionError(error, "teach.offers_failed");
  }
}

export async function resubmitApplicationAction(): Promise<FormState> {
  try {
    const tutor = await requireTutor();
    if (!(await resubmitApplication(tutor.tutorProfileId))) return formError("notAllowed");
    return saved("status.resubmitted");
  } catch (error) {
    return handleActionError(error, "teach.resubmit_failed");
  }
}

/** The file is read straight from the form: parseForm only handles text fields. */
export async function uploadTutorPhotoAction(
  _previous: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const tutor = await requireTutor();
    const file = formData.get("photo");
    if (!(file instanceof File) || file.size === 0)
      return formError("required", undefined, "photo");
    if (file.size > MAX_UPLOAD_BYTES) return formError("photoTooLarge", undefined, "photo");

    const result = await uploadTutorPhoto({
      tutorProfileId: tutor.tutorProfileId,
      file: new Uint8Array(await file.arrayBuffer()),
    });
    if (!result.ok) {
      return formError(
        result.error === "too_large" ? "photoTooLarge" : "photoNotImage",
        undefined,
        "photo",
      );
    }
    return saved("profile.photo.uploaded");
  } catch (error) {
    return handleActionError(error, "teach.photo_upload_failed");
  }
}

export async function removeTutorPhotoAction(
  _previous: FormState,
  _formData: FormData,
): Promise<FormState> {
  try {
    const tutor = await requireTutor();
    await deleteTutorPhotos(db, tutor.tutorProfileId);
    return saved("profile.photo.removed");
  } catch (error) {
    return handleActionError(error, "teach.photo_remove_failed");
  }
}
