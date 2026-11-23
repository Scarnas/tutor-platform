import { getLocale, getTranslations } from "next-intl/server";
import { formatDateWithWeekday, formatPrice, formatTimeRange } from "@/lib/format";
import { DefinitionList } from "@/ui/page";
import { lessonStatusTone, StatusLabel } from "@/ui/status-label";
import type { LessonContext } from "../context";

/** The facts of one lesson as a definition list, shared by the family, tutor and admin views. */
export async function LessonFacts({
  context,
  amount,
}: {
  context: LessonContext;
  /** Families see the price they paid; tutors see their own share. */
  amount: { label: string; cents: number };
}) {
  const [t, domain, locale] = await Promise.all([
    getTranslations("account.lesson"),
    getTranslations("domain"),
    getLocale(),
  ]);
  const { lesson } = context;

  return (
    <DefinitionList
      items={[
        {
          term: t("details.when"),
          value: (
            <span className="tabular">
              {formatDateWithWeekday(lesson.startsAt, locale)},{" "}
              {formatTimeRange(lesson.startsAt, lesson.endsAt, locale)}
            </span>
          ),
        },
        { term: t("details.tutor"), value: context.tutorName },
        { term: t("details.student"), value: context.studentName },
        { term: t("details.format"), value: domain(`formats.${lesson.format}`) },
        {
          term: amount.label,
          value: <span className="tabular">{formatPrice(amount.cents, locale)}</span>,
        },
        {
          term: t("details.status"),
          value: (
            <StatusLabel tone={lessonStatusTone(lesson.status)}>
              {domain(`lessonStatus.${lesson.status}`)}
            </StatusLabel>
          ),
        },
      ]}
    />
  );
}
