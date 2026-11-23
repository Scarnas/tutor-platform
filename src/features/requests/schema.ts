import { z } from "zod";
import { isUniversitySubject, subjectKeys } from "@/content/subjects";
import { REQUEST_GOALS, UNIVERSITY_LEVEL } from "@/domain/levels";
import { SCHEDULE_SLOTS } from "@/domain/schedule-slots";
import {
  acceptedSchema,
  emailSchema,
  levelSchema,
  optionalText,
  personNameSchema,
  phoneSchema,
} from "@/lib/validation";

export const REQUEST_FORMATS = ["online", "in_person", "either"] as const;

export const requestSchema = z
  .object({
    subject: z.enum(subjectKeys, "invalidChoice"),
    level: levelSchema,
    goal: z.enum(REQUEST_GOALS, "invalidChoice"),
    message: optionalText(1500),
    format: z.enum(REQUEST_FORMATS, "invalidChoice"),
    city: optionalText(80),
    scheduleSlots: z.array(z.enum(SCHEDULE_SLOTS), "selectAtLeastOne").min(1, "selectAtLeastOne"),
    contactName: personNameSchema,
    contactEmail: emailSchema,
    contactPhone: phoneSchema,
    privacyConsent: acceptedSchema,
  })
  .refine((value) => value.format === "online" || value.city !== null, {
    path: ["city"],
    message: "required",
  })
  // School classes do not apply to university subjects; matching needs the university level.
  .transform((value) =>
    isUniversitySubject(value.subject) ? { ...value, level: UNIVERSITY_LEVEL } : value,
  );

export type RequestInput = z.infer<typeof requestSchema>;

/** Which wizard step holds each field, so a server error can open the right step. */
export const REQUEST_STEPS = [
  ["subject", "level"],
  ["goal", "message"],
  ["format", "city"],
  ["scheduleSlots"],
  ["contactName", "contactEmail", "contactPhone", "privacyConsent"],
] as const;
