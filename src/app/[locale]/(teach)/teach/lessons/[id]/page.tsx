import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getPageMeta } from "@/content/meta";
import { canCloseLesson } from "@/domain/lesson-status";
import { closeLessonAction, saveLessonNoteAction } from "@/features/lessons/actions";
import { CancelLesson } from "@/features/lessons/components/cancel-lesson";
import { LessonFacts } from "@/features/lessons/components/lesson-facts";
import { loadLessonContext } from "@/features/lessons/context";
import { listLessonNotes } from "@/features/lessons/queries";
import { Link } from "@/i18n/navigation";
import { requirePermission } from "@/server/authz/guard";
import { can } from "@/server/authz/policy";
import { db } from "@/server/db/client";
import { studentProfiles } from "@/server/db/schema";
import { ActionForm } from "@/ui/action-form";
import { FormChoiceField, FormTextAreaField } from "@/ui/form-fields";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/teach/lessons/[id]", { locale, params: routeParams });
}

export default async function TeachLessonPage({ params }: Props) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  const context = await loadLessonContext(db, id);
  if (!context) notFound();
  const { lesson } = context;
  const parties = {
    guardianId: lesson.guardianId,
    tutorProfileId: lesson.tutorProfileId,
    studentProfileId: lesson.studentProfileId,
  };
  const user = await requirePermission({ action: "lesson.view", lesson: parties });
  if (user.role !== "tutor") notFound();

  const [t, domain, common, notes, [student]] = await Promise.all([
    getTranslations("teach.lesson"),
    getTranslations("domain"),
    getTranslations("common.actions"),
    listLessonNotes(lesson.id),
    db
      .select({ level: studentProfiles.level, learningNotes: studentProfiles.learningNotes })
      .from(studentProfiles)
      .where(eq(studentProfiles.id, lesson.studentProfileId)),
  ]);
  const now = new Date();
  const note = notes[0];
  const closable = canCloseLesson(lesson.status, lesson.endsAt, now);
  const canWriteNote =
    can(user, { action: "lesson_note.write", lesson: parties }) &&
    ["confirmed", "completed", "no_show"].includes(lesson.status);
  const canCancel =
    lesson.status === "confirmed" &&
    now < lesson.startsAt &&
    can(user, { action: "lesson.cancel", lesson: parties });

  return (
    <>
      <p className="pt-6">
        <Link href="/teach/lessons" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <AppPageHeader title={domain(`lessonOf.${context.subjectKey}`)} />
      <div className="mt-8 max-w-[44rem]">
        <LessonFacts
          context={context}
          amount={{ label: t("payout"), cents: lesson.tutorPayoutCents }}
        />
      </div>

      <Section title={t("studentTitle")}>
        <p>
          {t("studentLevel", {
            name: context.studentName,
            level: domain("level", { level: student?.level ?? 1 }),
          })}
        </p>
        <h3 className="mt-4 font-sans text-base font-semibold tracking-normal">
          {t("learningNotes")}
        </h3>
        <p className="max-w-measure text-ink-soft mt-1 whitespace-pre-line">
          {student?.learningNotes ?? t("noLearningNotes")}
        </p>
      </Section>

      {lesson.status === "confirmed" ? (
        <Section title={t("closeTitle")}>
          {closable ? (
            <>
              <p className="text-ink-soft mb-5">{t("closeLead")}</p>
              <div className="flex flex-wrap gap-3">
                {(["completed", "no_show"] as const).map((outcome) => (
                  <ActionForm key={outcome} action={closeLessonAction}>
                    <input type="hidden" name="lessonId" value={lesson.id} />
                    <input type="hidden" name="outcome" value={outcome} />
                    <SubmitButton
                      variant={outcome === "completed" ? "primary" : "secondary"}
                      pendingLabel={common("saving")}
                    >
                      {t(outcome === "completed" ? "completed" : "noShow")}
                    </SubmitButton>
                  </ActionForm>
                ))}
              </div>
            </>
          ) : (
            <p className="text-ink-soft">{t("closeTooEarly")}</p>
          )}
        </Section>
      ) : null}

      {canWriteNote ? (
        <Section title={t("noteTitle")}>
          <ActionForm action={saveLessonNoteAction} className="flex max-w-[40rem] flex-col gap-6">
            <input type="hidden" name="lessonId" value={lesson.id} />
            <FormTextAreaField
              name="body"
              label={t("noteBody")}
              defaultValue={note?.body ?? ""}
              rows={6}
              maxLength={4000}
              required
            />
            <FormTextAreaField
              name="homework"
              label={t("noteHomework")}
              defaultValue={note?.homework ?? ""}
              rows={3}
              maxLength={2000}
            />
            <FormChoiceField
              name="sharedWithFamily"
              label={t("noteShared")}
              description={t("noteSharedHint")}
              defaultChecked={note?.sharedWithFamily ?? true}
            />
            <SubmitButton pendingLabel={common("saving")} className="self-start">
              {t("noteSave")}
            </SubmitButton>
          </ActionForm>
        </Section>
      ) : null}

      {canCancel ? (
        <Section title={t("cancelTitle")}>
          <p className="max-w-measure text-ink-soft mb-5">{t("cancelLead")}</p>
          <CancelLesson lesson={lesson} actor="tutor" />
        </Section>
      ) : null}
    </>
  );
}
