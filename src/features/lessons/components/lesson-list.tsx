import { getLocale, getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { formatDateWithWeekday, formatTimeRange } from "@/lib/format";
import { lessonStatusTone, StatusLabel } from "@/ui/status-label";
import type { LessonSummary } from "../queries";

type LinkHref = ComponentProps<typeof Link>["href"];

/**
 * Lessons as rows: when, what, with whom, status. `counterpart` picks whose name is shown,
 * because a family wants the tutor's name and a tutor wants the student's.
 */
export async function LessonList({
  lessons,
  counterpart,
  hrefFor,
}: {
  lessons: LessonSummary[];
  counterpart: "tutor" | "student" | "both";
  hrefFor: (lesson: LessonSummary) => LinkHref;
}) {
  const [domain, locale] = await Promise.all([getTranslations("domain"), getLocale()]);

  return (
    <ul className="border-line border-t">
      {lessons.map((lesson) => {
        const student = `${lesson.studentName}, ${domain("levelShort", { level: lesson.studentLevel })}`;
        const who =
          counterpart === "tutor"
            ? `${lesson.tutorName} (${lesson.studentName})`
            : counterpart === "student"
              ? student
              : `${lesson.tutorName} / ${student}`;
        return (
          <li key={lesson.id} className="border-line border-b">
            <Link
              href={hrefFor(lesson)}
              className="group grid grid-cols-1 gap-x-6 gap-y-1 py-4 sm:grid-cols-[16rem_1fr_auto] sm:items-center"
            >
              <span className="tabular">
                <span className="decoration-accent block font-medium underline-offset-4 group-hover:underline">
                  {formatDateWithWeekday(lesson.startsAt, locale)}
                </span>
                <span className="text-ink-soft block text-sm">
                  {formatTimeRange(lesson.startsAt, lesson.endsAt, locale)}
                </span>
              </span>
              <span>
                <span className="block">{domain(`subjects.${lesson.subjectKey}`)}</span>
                <span className="text-ink-soft block text-sm">
                  {who}. {domain(`formats.${lesson.format}`)}
                </span>
              </span>
              <span>
                <StatusLabel tone={lessonStatusTone(lesson.status)}>
                  {domain(`lessonStatus.${lesson.status}`)}
                </StatusLabel>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
