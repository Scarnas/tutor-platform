import { z } from "zod";
import { policy } from "@/config/policy";
import { subjectKeys } from "@/content/subjects";
import { freeChangeDeadline } from "@/domain/cancellation";
import { formatDate, formatDateTime, formatPrice, formatTime, formatTimeRange } from "@/lib/format";
import { buildIcs } from "@/lib/ics";
import type { EmailAttachment } from "./provider";
import type { EmailContent } from "./shell";

/** A translator over the whole message catalogue, e.g. t("emails.receipt.subject"). */
export type Translate = (key: string, values?: Record<string, string | number>) => string;

export type TemplateContext = { t: Translate; locale: string };

export type BuiltEmail = {
  subject: string;
  content: EmailContent;
  attachments?: EmailAttachment[];
  replyTo?: string;
};

type TemplateDefinition<Schema extends z.ZodType> = {
  schema: Schema;
  /** Declared as a method so a specific template is assignable to the general type. */
  build(props: z.infer<Schema>, context: TemplateContext): BuiltEmail;
};

const defineTemplate = <Schema extends z.ZodType>(
  definition: TemplateDefinition<Schema>,
): TemplateDefinition<Schema> => definition;

const name = z.string().min(1);
const url = z.url();
const subjectKey = z.enum(subjectKeys);
const recipient = z.enum(["guardian", "tutor"]);
const level = z.number().int().min(1).max(13);

const lesson = z.object({
  lessonId: z.uuid(),
  subjectKey,
  tutorName: name,
  studentName: name,
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  format: z.enum(["online", "in_person"]),
});

type LessonProps = z.infer<typeof lesson>;

const greeting = (t: Translate, recipientName: string): string =>
  t("emails.greeting", { name: recipientName });

function lessonDetails(props: LessonProps, { t, locale }: TemplateContext) {
  const start = new Date(props.startsAt);
  const end = new Date(props.endsAt);
  return [
    { term: t("emails.details.subject"), value: t(`domain.subjects.${props.subjectKey}`) },
    { term: t("emails.details.tutor"), value: props.tutorName },
    { term: t("emails.details.student"), value: props.studentName },
    {
      term: t("emails.details.time"),
      value: `${formatDate(start, locale)}, ${formatTimeRange(start, end, locale)}`,
    },
    { term: t("emails.details.format"), value: t(`domain.formats.${props.format}`) },
  ];
}

function lessonCalendarFile(
  props: LessonProps & { to: z.infer<typeof recipient>; manageUrl: string; sequence: number },
  { t }: TemplateContext,
): EmailAttachment {
  const descriptionKey = props.to === "tutor" ? "icsDescriptionTutor" : "icsDescriptionGuardian";
  return {
    filename: "pamoka.ics",
    contentType: "text/calendar; charset=utf-8; method=PUBLISH",
    content: buildIcs({
      uid: `lesson-${props.lessonId}@tutorbase`,
      start: new Date(props.startsAt),
      end: new Date(props.endsAt),
      stamp: new Date(),
      sequence: props.sequence,
      summary: t("emails.booking_confirmed.icsSummary", {
        lesson: t(`domain.lessonOf.${props.subjectKey}`),
      }),
      description: t(`emails.booking_confirmed.${descriptionKey}`, {
        tutorName: props.tutorName,
        studentName: props.studentName,
      }),
      url: props.manageUrl,
    }),
  };
}

export const emailTemplates = {
  verify_email: defineTemplate({
    schema: z.object({ name, url }),
    build: (props, { t }) => ({
      subject: t("emails.verify_email.subject"),
      content: {
        heading: t("emails.verify_email.heading"),
        preview: t("emails.verify_email.heading"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.verify_email.body", { hours: policy.auth.emailVerificationHours }),
        ],
        action: { label: t("emails.verify_email.action"), url: props.url },
        footnote: t("emails.verify_email.footnote"),
      },
    }),
  }),

  password_reset: defineTemplate({
    schema: z.object({ name, url }),
    build: (props, { t }) => ({
      subject: t("emails.password_reset.subject"),
      content: {
        heading: t("emails.password_reset.heading"),
        preview: t("emails.password_reset.heading"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.password_reset.body", { minutes: policy.auth.passwordResetMinutes }),
        ],
        action: { label: t("emails.password_reset.action"), url: props.url },
        footnote: t("emails.password_reset.footnote"),
      },
    }),
  }),

  student_invite: defineTemplate({
    schema: z.object({ studentName: name, guardianName: name, url }),
    build: (props, { t }) => ({
      subject: t("emails.student_invite.subject", { guardianName: props.guardianName }),
      content: {
        heading: t("emails.student_invite.heading"),
        preview: t("emails.student_invite.heading"),
        paragraphs: [
          greeting(t, props.studentName),
          t("emails.student_invite.body", { guardianName: props.guardianName }),
          t("emails.student_invite.validity", { days: policy.auth.studentInviteDays }),
        ],
        action: { label: t("emails.student_invite.action"), url: props.url },
      },
    }),
  }),

  request_received: defineTemplate({
    schema: z.object({ name, subjectKey, level }),
    build: (props, { t }) => ({
      subject: t("emails.request_received.subject"),
      content: {
        heading: t("emails.request_received.heading"),
        preview: t("emails.request_received.heading"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.request_received.body", {
            subject: t(`domain.subjectsGenitive.${props.subjectKey}`),
            level: t("domain.level", { level: props.level }),
          }),
          t("emails.request_received.next", { days: policy.requests.responseBusinessDays }),
        ],
        footnote: t("emails.request_received.footnote"),
      },
    }),
  }),

  request_received_admin: defineTemplate({
    schema: z.object({ subjectKey, level, contactName: name, url }),
    build: (props, { t }) => {
      const subject = t(`domain.subjects.${props.subjectKey}`);
      const levelLabel = t("domain.level", { level: props.level });
      return {
        subject: t("emails.request_received_admin.subject", { subject, level: levelLabel }),
        content: {
          heading: t("emails.request_received_admin.heading"),
          preview: `${subject}, ${levelLabel}`,
          paragraphs: [t("emails.request_received_admin.body")],
          details: [
            { term: t("emails.details.subject"), value: subject },
            { term: t("emails.details.level"), value: levelLabel },
            { term: t("emails.details.contact"), value: props.contactName },
          ],
          action: { label: t("emails.request_received_admin.action"), url: props.url },
        },
      };
    },
  }),

  tutor_matched: defineTemplate({
    schema: z.object({ name, tutorName: name, subjectKey, url }),
    build: (props, { t }) => ({
      subject: t("emails.tutor_matched.subject"),
      content: {
        heading: t("emails.tutor_matched.heading"),
        preview: t("emails.tutor_matched.heading"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.tutor_matched.body", {
            subject: t(`domain.subjectsGenitive.${props.subjectKey}`),
            tutorName: props.tutorName,
          }),
          t("emails.tutor_matched.next"),
        ],
        action: { label: t("emails.tutor_matched.action"), url: props.url },
        footnote: t("emails.tutor_matched.footnote"),
      },
    }),
  }),

  booking_confirmed: defineTemplate({
    schema: lesson.extend({
      to: recipient,
      name,
      manageUrl: url,
      priceCents: z.number().int().min(0).optional(),
    }),
    build: (props, context) => {
      const { t, locale } = context;
      const start = new Date(props.startsAt);
      const isTutor = props.to === "tutor";
      const details = lessonDetails(props, context);
      if (!isTutor && props.priceCents !== undefined) {
        details.push({
          term: t("emails.details.price"),
          value: formatPrice(props.priceCents, locale),
        });
      }
      return {
        subject: t(`emails.booking_confirmed.${isTutor ? "subjectTutor" : "subjectGuardian"}`, {
          date: formatDateTime(start, locale),
        }),
        content: {
          heading: t("emails.booking_confirmed.heading"),
          preview: formatDateTime(start, locale),
          paragraphs: [
            greeting(t, props.name),
            t(`emails.booking_confirmed.${isTutor ? "bodyTutor" : "bodyGuardian"}`),
          ],
          details,
          action: { label: t("emails.booking_confirmed.action"), url: props.manageUrl },
          footnote: isTutor
            ? undefined
            : t("emails.booking_confirmed.footnote", {
                deadline: formatDateTime(freeChangeDeadline(start, policy.cancellation), locale),
              }),
        },
        attachments: [lessonCalendarFile({ ...props, sequence: 0 }, context)],
      };
    },
  }),

  series_confirmed: defineTemplate({
    schema: lesson.omit({ lessonId: true, startsAt: true, endsAt: true }).extend({
      to: recipient,
      name,
      lessons: z
        .array(
          z.object({ lessonId: z.uuid(), startsAt: z.iso.datetime(), endsAt: z.iso.datetime() }),
        )
        .min(1),
      totalCents: z.number().int().min(0),
      listUrl: url,
    }),
    build: (props, context) => {
      const { t, locale } = context;
      const isTutor = props.to === "tutor";
      const count = props.lessons.length;
      const details = [
        { term: t("emails.details.subject"), value: t(`domain.subjects.${props.subjectKey}`) },
        { term: t("emails.details.tutor"), value: props.tutorName },
        { term: t("emails.details.student"), value: props.studentName },
        { term: t("emails.details.format"), value: t(`domain.formats.${props.format}`) },
        ...props.lessons.map((item, index) => ({
          term: t("emails.series_confirmed.lesson", { number: index + 1 }),
          value: `${formatDate(new Date(item.startsAt), locale)}, ${formatTimeRange(new Date(item.startsAt), new Date(item.endsAt), locale)}`,
        })),
      ];
      if (!isTutor) {
        details.push({
          term: t("emails.series_confirmed.total"),
          value: formatPrice(props.totalCents, locale),
        });
      }
      return {
        subject: t(`emails.series_confirmed.${isTutor ? "subjectTutor" : "subjectGuardian"}`, {
          count,
        }),
        content: {
          heading: t("emails.series_confirmed.heading", { count }),
          preview: formatDateTime(new Date(props.lessons[0]!.startsAt), locale),
          paragraphs: [
            greeting(t, props.name),
            t(`emails.series_confirmed.${isTutor ? "bodyTutor" : "bodyGuardian"}`, { count }),
          ],
          details,
          action: { label: t("emails.series_confirmed.action"), url: props.listUrl },
          footnote: isTutor
            ? undefined
            : t("emails.series_confirmed.footnote", {
                hours: policy.cancellation.freeUntilHoursBefore,
              }),
        },
        attachments: [
          {
            filename: "pamokos.ics",
            contentType: "text/calendar; charset=utf-8; method=PUBLISH",
            content: buildIcs(
              props.lessons.map((item) => ({
                uid: `lesson-${item.lessonId}@tutorbase`,
                start: new Date(item.startsAt),
                end: new Date(item.endsAt),
                stamp: new Date(),
                sequence: 0,
                summary: t("emails.booking_confirmed.icsSummary", {
                  lesson: t(`domain.lessonOf.${props.subjectKey}`),
                }),
                description: t(
                  `emails.booking_confirmed.${isTutor ? "icsDescriptionTutor" : "icsDescriptionGuardian"}`,
                  { tutorName: props.tutorName, studentName: props.studentName },
                ),
                url: props.listUrl,
              })),
            ),
          },
        ],
      };
    },
  }),

  lesson_reminder: defineTemplate({
    schema: lesson.extend({ to: recipient, name, manageUrl: url, hoursBefore: z.number().int() }),
    build: (props, context) => {
      const { t, locale } = context;
      const kind = props.hoursBefore >= 24 ? "Day" : "Hour";
      return {
        subject: t(`emails.lesson_reminder.subject${kind}`, {
          time: formatTime(new Date(props.startsAt), locale),
        }),
        content: {
          heading: t(`emails.lesson_reminder.heading${kind}`),
          preview: formatDateTime(new Date(props.startsAt), locale),
          paragraphs: [
            greeting(t, props.name),
            t("emails.lesson_reminder.body", {
              subject: t(`domain.subjectsGenitive.${props.subjectKey}`),
            }),
          ],
          details: lessonDetails(props, context),
          action: { label: t("emails.lesson_reminder.action"), url: props.manageUrl },
        },
      };
    },
  }),

  lesson_cancelled: defineTemplate({
    schema: lesson.extend({
      to: recipient,
      name,
      cancelledBy: z.enum(["guardian", "tutor", "admin"]),
      reason: z.string().optional(),
      priceCents: z.number().int().min(0),
      feeCents: z.number().int().min(0),
    }),
    build: (props, context) => {
      const { t, locale } = context;
      const by = { guardian: "byGuardian", tutor: "byTutor", admin: "byAdmin" }[props.cancelledBy];
      const paragraphs = [greeting(t, props.name), t(`emails.lesson_cancelled.${by}`)];
      if (props.reason)
        paragraphs.push(t("emails.lesson_cancelled.reason", { reason: props.reason }));
      if (props.to === "guardian" && props.priceCents > 0) {
        const refundCents = props.priceCents - props.feeCents;
        if (props.feeCents === 0) {
          paragraphs.push(
            t("emails.lesson_cancelled.refundFull", { amount: formatPrice(refundCents, locale) }),
          );
        } else if (refundCents === 0) {
          paragraphs.push(
            t("emails.lesson_cancelled.refundNone", {
              hours: policy.cancellation.freeUntilHoursBefore,
            }),
          );
        } else {
          paragraphs.push(
            t("emails.lesson_cancelled.refundPartial", {
              amount: formatPrice(refundCents, locale),
              fee: formatPrice(props.feeCents, locale),
            }),
          );
        }
      }
      return {
        subject: t("emails.lesson_cancelled.subject", {
          date: formatDateTime(new Date(props.startsAt), locale),
        }),
        content: {
          heading: t("emails.lesson_cancelled.heading"),
          preview: formatDateTime(new Date(props.startsAt), locale),
          paragraphs,
          details: lessonDetails(props, context),
        },
      };
    },
  }),

  lesson_rescheduled: defineTemplate({
    schema: lesson.extend({
      to: recipient,
      name,
      manageUrl: url,
      previousStartsAt: z.iso.datetime(),
      sequence: z.number().int().min(1),
    }),
    build: (props, context) => {
      const { t, locale } = context;
      return {
        subject: t("emails.lesson_rescheduled.subject", {
          date: formatDateTime(new Date(props.startsAt), locale),
        }),
        content: {
          heading: t("emails.lesson_rescheduled.heading"),
          preview: formatDateTime(new Date(props.startsAt), locale),
          paragraphs: [
            greeting(t, props.name),
            t("emails.lesson_rescheduled.body", {
              previous: formatDateTime(new Date(props.previousStartsAt), locale),
            }),
          ],
          details: lessonDetails(props, context),
          action: { label: t("emails.lesson_rescheduled.action"), url: props.manageUrl },
        },
        attachments: [lessonCalendarFile(props, context)],
      };
    },
  }),

  receipt: defineTemplate({
    schema: z.object({
      name,
      invoiceNumber: z.string().min(1),
      amountCents: z.number().int().positive(),
      paidAt: z.iso.datetime(),
      kind: z.enum(["lesson", "package"]),
      creditCents: z.number().int().positive().optional(),
      url,
    }),
    build: (props, { t, locale }) => ({
      subject: t("emails.receipt.subject", { number: props.invoiceNumber }),
      content: {
        heading: t("emails.receipt.heading"),
        preview: formatPrice(props.amountCents, locale),
        paragraphs: [
          greeting(t, props.name),
          props.kind === "package" && props.creditCents !== undefined
            ? t("emails.receipt.bodyPackage", { credit: formatPrice(props.creditCents, locale) })
            : t("emails.receipt.bodyLesson"),
        ],
        details: [
          { term: t("emails.details.number"), value: props.invoiceNumber },
          { term: t("emails.details.amount"), value: formatPrice(props.amountCents, locale) },
          {
            term: t("emails.details.paidAt"),
            value: formatDateTime(new Date(props.paidAt), locale),
          },
        ],
        action: { label: t("emails.receipt.action"), url: props.url },
      },
    }),
  }),

  application_received: defineTemplate({
    schema: z.object({ name, url }),
    build: (props, { t }) => ({
      subject: t("emails.application_received.subject"),
      content: {
        heading: t("emails.application_received.heading"),
        preview: t("emails.application_received.heading"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.application_received.body"),
          t("emails.application_received.next"),
        ],
        action: { label: t("emails.application_received.action"), url: props.url },
      },
    }),
  }),

  application_received_admin: defineTemplate({
    schema: z.object({ tutorName: name, url }),
    build: (props, { t }) => ({
      subject: t("emails.application_received_admin.subject"),
      content: {
        heading: t("emails.application_received_admin.heading"),
        preview: props.tutorName,
        paragraphs: [t("emails.application_received_admin.body")],
        details: [{ term: t("emails.details.tutor"), value: props.tutorName }],
        action: { label: t("emails.application_received_admin.action"), url: props.url },
      },
    }),
  }),

  application_approved: defineTemplate({
    schema: z.object({ name, url }),
    build: (props, { t }) => ({
      subject: t("emails.application_approved.subject"),
      content: {
        heading: t("emails.application_approved.heading"),
        preview: t("emails.application_approved.subject"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.application_approved.body"),
          t("emails.application_approved.next"),
        ],
        action: { label: t("emails.application_approved.action"), url: props.url },
      },
    }),
  }),

  application_rejected: defineTemplate({
    schema: z.object({ name, reason: z.string().min(1) }),
    build: (props, { t }) => ({
      subject: t("emails.application_rejected.subject"),
      content: {
        heading: t("emails.application_rejected.heading"),
        preview: t("emails.application_rejected.subject"),
        paragraphs: [
          greeting(t, props.name),
          t("emails.application_rejected.body"),
          t("emails.application_rejected.reason", { reason: props.reason }),
        ],
        footnote: t("emails.application_rejected.footnote"),
      },
    }),
  }),

  contact_message: defineTemplate({
    schema: z.object({ fromName: name, fromEmail: z.email(), message: z.string().min(1) }),
    build: (props, { t }) => ({
      subject: t("emails.contact_message.subject"),
      replyTo: props.fromEmail,
      content: {
        heading: t("emails.contact_message.heading"),
        preview: props.fromName,
        paragraphs: [props.message],
        details: [
          { term: t("emails.details.from"), value: props.fromName },
          { term: t("emails.details.email"), value: props.fromEmail },
        ],
        footnote: t("emails.contact_message.body"),
      },
    }),
  }),
} as const;

export type EmailTemplateName = keyof typeof emailTemplates;
export type EmailProps<Name extends EmailTemplateName> = z.input<
  (typeof emailTemplates)[Name]["schema"]
>;

/** Validates stored props against the template's schema, then builds the email from them. */
export function buildEmail(
  template: EmailTemplateName,
  payload: unknown,
  context: TemplateContext,
): BuiltEmail {
  const definition: TemplateDefinition<z.ZodType> = emailTemplates[template];
  return definition.build(definition.schema.parse(payload), context);
}

export function isEmailTemplateName(value: string): value is EmailTemplateName {
  return Object.hasOwn(emailTemplates, value);
}
