import { z } from "zod";
import { policy } from "@/config/policy";
import { subjectKeys, TUTOR_LANGUAGES } from "@/content/subjects";
import {
  acceptedSchema,
  emailSchema,
  levelSchema,
  optionalText,
  passwordSchema,
  personNameSchema,
  phoneSchema,
  requiredText,
} from "@/lib/validation";

const { minHourlyRateCents, maxHourlyRateCents } = policy.pricing;

/** Whole euros per hour, within the range the agency accepts. */
export const hourlyRateEurosSchema = z.coerce
  .number("invalidNumber")
  .int("invalidNumber")
  .min(minHourlyRateCents / 100, "rateOutOfRange")
  .max(maxHourlyRateCents / 100, "rateOutOfRange");

export const tutorApplicationSchema = z
  .object({
    fullName: personNameSchema,
    email: emailSchema,
    phone: phoneSchema,
    password: passwordSchema,
    subjects: z.array(z.enum(subjectKeys), "selectAtLeastOne").min(1, "selectAtLeastOne"),
    minLevel: levelSchema,
    maxLevel: levelSchema,
    hourlyRate: hourlyRateEurosSchema,
    languages: z.array(z.enum(TUTOR_LANGUAGES), "selectAtLeastOne").min(1, "selectAtLeastOne"),
    offersOnline: z.literal("on").optional(),
    offersInPerson: z.literal("on").optional(),
    city: optionalText(80),
    education: requiredText(1500),
    applicationNote: requiredText(2000),
    acceptTerms: acceptedSchema,
  })
  .refine((value) => value.minLevel <= value.maxLevel, {
    path: ["maxLevel"],
    message: "levelOrder",
  })
  .refine((value) => value.offersOnline || value.offersInPerson, {
    path: ["offersOnline"],
    message: "selectAtLeastOne",
  })
  .refine((value) => !value.offersInPerson || value.city !== null, {
    path: ["city"],
    message: "required",
  });

export type TutorApplicationInput = z.infer<typeof tutorApplicationSchema>;
