import { z } from "zod";
import { policy } from "@/config/policy";
import { subjectCatalog, TUTOR_LANGUAGES } from "@/content/subjects";
import { LEVEL_BANDS, type LevelBand } from "@/domain/levels";
import { REQUEST_STEPS } from "@/features/requests/schema";

/**
 * What the browser may report about the site. Every value is an enum, a number or a code
 * identifier: there is no free text, so nothing a visitor typed can end up in an event.
 */
const subjectSlugs = subjectCatalog.map((subject) => subject.slug) as [string, ...string[]];
const levelBands = Object.keys(LEVEL_BANDS) as [LevelBand, ...LevelBand[]];

export const VITAL_METRICS = ["LCP", "INP", "CLS", "FCP", "TTFB"] as const;
export type VitalMetric = (typeof VITAL_METRICS)[number];

export const MAX_EVENTS_PER_BATCH = 20;
export const MAX_BATCH_BYTES = 8 * 1024;

/** A pathname only: the query string and fragment never leave the browser. */
const path = z
  .string()
  .max(200)
  .regex(/^\/[^\s?#]*$/);
/** An internal route id such as "/tutor/[slug]". */
const route = z
  .string()
  .max(100)
  .regex(/^\/[A-Za-z0-9[\]/._-]*$/)
  .optional();
const identifier = z.string().regex(/^[A-Za-z0-9_$.-]{1,64}$/);

const event = <Name extends string, Props extends z.ZodType>(name: Name, props: Props) =>
  z.strictObject({ name: z.literal(name), path, route, props });
const noProps = z.strictObject({}).optional();

export const siteEventSchema = z.discriminatedUnion("name", [
  z.strictObject({
    name: z.literal("page.view"),
    path,
    route,
    props: noProps,
    /** Sent with the first view of a visit only, and reduced to a host on the server. */
    referrer: z.string().max(500).optional(),
    utmSource: z.string().max(200).optional(),
    utmMedium: z.string().max(200).optional(),
    utmCampaign: z.string().max(200).optional(),
  }),
  event("page.not_found", noProps),
  event(
    "tutors.search",
    z.strictObject({
      subject: z.enum(subjectSlugs).optional(),
      level: z.enum(levelBands).optional(),
      format: z.enum(["online", "in_person"]).optional(),
      language: z.enum(TUTOR_LANGUAGES).optional(),
      maxPrice: z.number().int().min(1).max(500).optional(),
      results: z.number().int().min(0).max(100_000),
    }),
  ),
  event(
    "request.step",
    z.strictObject({ step: z.number().int().min(1).max(REQUEST_STEPS.length) }),
  ),
  event("booking.opened", noProps),
  event(
    "booking.slot_selected",
    z.strictObject({
      durationMinutes: z
        .number()
        .refine((value) =>
          (policy.booking.lessonDurationsMinutes as readonly number[]).includes(value),
        ),
    }),
  ),
  event(
    "payment.returned",
    z.strictObject({ outcome: z.enum(["succeeded", "pending", "failed"]) }),
  ),
  event(
    "vital",
    z.strictObject({
      metric: z.enum(VITAL_METRICS),
      /** Milliseconds, or a unitless score for CLS. */
      value: z.number().min(0).max(600_000),
      rating: z.enum(["good", "needs-improvement", "poor"]),
    }),
  ),
  event(
    "error.client",
    z.strictObject({
      source: z.enum(["boundary", "window"]),
      errorName: identifier,
      digest: identifier.optional(),
    }),
  ),
]);

export type SiteEvent = z.infer<typeof siteEventSchema>;
export type SiteEventName = SiteEvent["name"];
/** Recorded by the server itself (src/instrumentation.ts), never accepted from a browser. */
export type ServerEventName = "error.server";

type PropsOf<Name extends SiteEventName> = NonNullable<Extract<SiteEvent, { name: Name }>["props"]>;
/** Events that carry no props can be tracked with the name alone. */
export type TrackArgs<Name extends SiteEventName> =
  Record<string, never> extends PropsOf<Name>
    ? [name: Name, props?: PropsOf<Name>]
    : [name: Name, props: PropsOf<Name>];

/** What the browser posts: the events of one flush, all from the same page load. */
export const eventBatchSchema = z.object({
  visitId: z.uuid(),
  events: z.array(z.unknown()).min(1).max(MAX_EVENTS_PER_BATCH),
});
