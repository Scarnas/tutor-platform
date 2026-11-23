import { z } from "zod";
import { subjectCatalog, TUTOR_LANGUAGES } from "@/content/subjects";
import { LEVEL_BANDS, type LevelBand } from "@/domain/levels";

const slugs = subjectCatalog.map((subject) => subject.slug) as [string, ...string[]];
const bands = Object.keys(LEVEL_BANDS) as [LevelBand, ...LevelBand[]];

/** A filter that is absent, empty or not one of the allowed values is simply not applied. */
const optional = <Schema extends z.ZodType>(schema: Schema) =>
  z.preprocess((value) => (value === "" ? undefined : value), schema.optional()).catch(undefined);

export const tutorFiltersSchema = z.object({
  subject: optional(z.enum(slugs)),
  level: optional(z.enum(bands)),
  format: optional(z.enum(["online", "in_person"])),
  language: optional(z.enum(TUTOR_LANGUAGES)),
  /** Highest acceptable hourly rate, in whole euros. */
  maxPrice: optional(z.coerce.number().int().min(1).max(500)),
  page: z.coerce.number().int().min(1).max(500).catch(1),
});

export type TutorFilters = z.infer<typeof tutorFiltersSchema>;

export const PRICE_FILTER_STEPS_EUR = [15, 20, 25, 30, 40, 50] as const;
export const TUTORS_PER_PAGE = 12;

type RawSearchParams = Record<string, string | string[] | undefined>;

export function parseTutorFilters(searchParams: RawSearchParams): TutorFilters {
  const single = Object.fromEntries(
    Object.entries(searchParams).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );
  return tutorFiltersSchema.parse(single);
}

export function hasActiveFilters(filters: TutorFilters): boolean {
  const { page: _page, ...rest } = filters;
  return Object.values(rest).some((value) => value !== undefined);
}
