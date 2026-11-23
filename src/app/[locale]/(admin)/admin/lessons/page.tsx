import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { canCloseLesson, LESSON_STATUSES, type LessonStatus } from "@/domain/lesson-status";
import { closeLessonAction } from "@/features/lessons/actions";
import { CancelLesson } from "@/features/lessons/components/cancel-lesson";
import { listAllLessons } from "@/features/lessons/queries";
import { formatDate, formatPrice, formatTimeRange } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { Button } from "@/ui/button";
import { DataTable } from "@/ui/data-table";
import { SelectField } from "@/ui/field";
import { Pagination } from "@/ui/pagination";
import { AppPageHeader } from "@/ui/section";
import { lessonStatusTone, StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/lessons", { locale: await getLocale() });
}

const isStatus = (value: string | undefined): value is LessonStatus =>
  (LESSON_STATUSES as readonly string[]).includes(value ?? "");

export default async function AdminLessonsPage({
  searchParams,
}: {
  searchParams: Promise<{ busena?: string; page?: string }>;
}) {
  const [, { busena, page: rawPage }, t, teach, domain, common, locale] = await Promise.all([
    requireArea("admin"),
    searchParams,
    getTranslations("admin.lessons"),
    getTranslations("teach.lesson"),
    getTranslations("domain"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  const status = isStatus(busena) ? busena : undefined;
  const page = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);
  const { lessons, pageCount } = await listAllLessons({ status }, page);
  const now = new Date();

  return (
    <>
      <AppPageHeader title={t("title")} />
      <form method="get" className="mt-8 flex max-w-[28rem] items-end gap-4">
        <SelectField
          name="busena"
          label={t("filter")}
          defaultValue={status ?? ""}
          className="flex-1"
        >
          <option value="">{t("all")}</option>
          {LESSON_STATUSES.map((value) => (
            <option key={value} value={value}>
              {domain(`lessonStatus.${value}`)}
            </option>
          ))}
        </SelectField>
        <Button type="submit" variant="secondary">
          {t("apply")}
        </Button>
      </form>

      <div className="mt-8">
        {lessons.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            minWidth="56rem"
            columns={[
              { label: domain("columns.when") },
              { label: domain("columns.subject") },
              { label: domain("columns.parties") },
              { label: domain("columns.price"), align: "right" },
              { label: domain("columns.status") },
              { label: t("manageTitle") },
            ]}
            rows={lessons.map((lesson) => ({
              key: lesson.id,
              cells: [
                <span key="when" className="tabular whitespace-nowrap">
                  {formatDate(lesson.startsAt, locale)}
                  <span className="text-ink-soft block text-sm">
                    {formatTimeRange(lesson.startsAt, lesson.endsAt, locale)}
                  </span>
                </span>,
                domain(`subjects.${lesson.subjectKey}`),
                <span key="parties">
                  {lesson.tutorName}
                  <span className="text-ink-soft block text-sm">
                    {lesson.guardianName} ({lesson.studentName})
                  </span>
                </span>,
                <span key="price" className="tabular">
                  {formatPrice(lesson.priceCents, locale)}
                </span>,
                <StatusLabel key="status" tone={lessonStatusTone(lesson.status)}>
                  {domain(`lessonStatus.${lesson.status}`)}
                </StatusLabel>,
                canCloseLesson(lesson.status, lesson.endsAt, now) ? (
                  <div key="close" className="flex flex-wrap gap-2">
                    {(["completed", "no_show"] as const).map((outcome) => (
                      <ActionForm key={outcome} action={closeLessonAction}>
                        <input type="hidden" name="lessonId" value={lesson.id} />
                        <input type="hidden" name="outcome" value={outcome} />
                        <SubmitButton variant="secondary" size="sm" pendingLabel={common("saving")}>
                          {teach(outcome === "completed" ? "completed" : "noShow")}
                        </SubmitButton>
                      </ActionForm>
                    ))}
                  </div>
                ) : (lesson.status === "confirmed" || lesson.status === "requested") &&
                  now < lesson.startsAt ? (
                  <CancelLesson key="cancel" lesson={lesson} actor="admin" />
                ) : null,
              ],
            }))}
          />
        )}
      </div>
      <Pagination
        page={page}
        pageCount={pageCount}
        hrefFor={(target) => ({
          pathname: "/admin/lessons",
          query: {
            ...(status ? { busena: status } : {}),
            ...(target > 1 ? { page: String(target) } : {}),
          },
        })}
      />
    </>
  );
}
