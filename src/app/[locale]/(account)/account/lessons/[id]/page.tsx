import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { freeChangeDeadline, isWithinFreeWindow } from "@/domain/cancellation";
import { canReviewLesson } from "@/domain/lesson-status";
import { chargedCents } from "@/domain/pricing";
import {
  cancelSeriesAction,
  createReviewAction,
  rescheduleLessonAction,
} from "@/features/lessons/actions";
import { CancelLesson } from "@/features/lessons/components/cancel-lesson";
import { LessonFacts } from "@/features/lessons/components/lesson-facts";
import { SlotSection } from "@/features/lessons/components/slot-section";
import { loadLessonContext } from "@/features/lessons/context";
import { getLessonReview, listLessonNotes } from "@/features/lessons/queries";
import { listRemainingSeriesLessons, seriesPosition } from "@/features/lessons/series";
import { Link } from "@/i18n/navigation";
import { formatDateTime, formatPrice, formatTime } from "@/lib/format";
import { requirePermission } from "@/server/authz/guard";
import { can } from "@/server/authz/policy";
import { db } from "@/server/db/client";
import { ActionForm } from "@/ui/action-form";
import { FormSelectField, FormTextAreaField } from "@/ui/form-fields";
import { Notice } from "@/ui/notice";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/account/lessons/[id]", { locale, params: routeParams });
}

type Props = { params: Promise<{ id: string }>; searchParams: Promise<{ rezervuota?: string }> };

export default async function AccountLessonPage({ params, searchParams }: Props) {
  const [{ id }, { rezervuota }] = await Promise.all([params, searchParams]);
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
  if (user.role !== "guardian" && user.role !== "student") notFound();

  const [t, review, booking, domain, common, locale, allNotes, existingReview] = await Promise.all([
    getTranslations("account.lesson"),
    getTranslations("account.review"),
    getTranslations("booking"),
    getTranslations("domain"),
    getTranslations("common"),
    getLocale(),
    listLessonNotes(lesson.id),
    getLessonReview(lesson.id),
  ]);

  const now = new Date();
  const [series, seriesRemaining] = await Promise.all([
    seriesPosition(db, lesson),
    lesson.seriesId ? listRemainingSeriesLessons(lesson.seriesId, now) : [],
  ]);
  const notes = allNotes.filter((note) =>
    can(user, {
      action: "lesson_note.read",
      lesson: parties,
      sharedWithFamily: note.sharedWithFamily,
    }),
  );
  const isAhead = now < lesson.startsAt;
  const canCancel =
    isAhead &&
    (lesson.status === "confirmed" || lesson.status === "requested") &&
    can(user, { action: "lesson.cancel", lesson: parties });
  const withinFreeWindow = isWithinFreeWindow(lesson.startsAt, now, policy.cancellation);
  const canReschedule =
    isAhead &&
    lesson.status === "confirmed" &&
    withinFreeWindow &&
    can(user, { action: "lesson.reschedule", lesson: parties });
  const durationMinutes = (lesson.endsAt.getTime() - lesson.startsAt.getTime()) / 60_000;
  const hours = policy.cancellation.freeUntilHoursBefore;

  return (
    <>
      <p className="pt-6">
        <Link href="/account/lessons" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <AppPageHeader title={domain(`lessonOf.${context.subjectKey}`)} />

      {rezervuota && lesson.status === "confirmed" ? (
        <Notice tone="success" className="max-w-measure mt-6">
          {t("booked")}
        </Notice>
      ) : null}
      {lesson.status === "requested" && lesson.holdExpiresAt ? (
        <Notice className="max-w-measure mt-6">
          {t("awaitingPayment", { time: formatTime(lesson.holdExpiresAt, locale) })}
        </Notice>
      ) : null}

      <div className="mt-8 max-w-[44rem]">
        <LessonFacts
          context={context}
          amount={{ label: t("details.price"), cents: chargedCents(lesson) }}
        />
        {series ? (
          <p className="text-ink-soft mt-4">
            {booking("series.position", { position: series.position, total: series.total })}
          </p>
        ) : null}
        {lesson.discountCents > 0 ? (
          <p className="text-ink-soft mt-4">
            {t(lesson.discountSource === "promo" ? "discountPromo" : "discountWelcome", {
              amount: formatPrice(lesson.discountCents, locale),
              full: formatPrice(lesson.priceCents, locale),
            })}
          </p>
        ) : null}
        {lesson.cancellationFeeCents > 0 ? (
          <p className="text-ink-soft mt-4">
            {t("cancelledFee", { fee: formatPrice(lesson.cancellationFeeCents, locale) })}
          </p>
        ) : null}
        {lesson.cancellationReason ? (
          <p className="text-ink-soft mt-2">
            {t("cancellationReason", { reason: lesson.cancellationReason })}
          </p>
        ) : null}
      </div>

      {lesson.status === "confirmed" && isAhead ? (
        <Section title={t("joinTitle")}>
          {lesson.format === "in_person" ? (
            <p className="max-w-measure">{t("inPerson", { city: context.tutorCity ?? "" })}</p>
          ) : context.meetingUrl ? (
            <a href={context.meetingUrl} className="link" rel="noopener noreferrer" target="_blank">
              {t("joinLink")}
            </a>
          ) : (
            <p className="max-w-measure text-ink-soft">{t("joinMissing")}</p>
          )}
        </Section>
      ) : null}

      {canCancel || canReschedule ? (
        <Section title={t("changeTitle")}>
          <p className="max-w-measure text-ink-soft">
            {lesson.status === "requested"
              ? booking("cancel.unpaidOutcome")
              : withinFreeWindow
                ? t("freeUntil", {
                    deadline: formatDateTime(
                      freeChangeDeadline(lesson.startsAt, policy.cancellation),
                      locale,
                    ),
                  })
                : t("lateNotice", { hours })}
          </p>
          {canReschedule ? (
            <details className="border-line mt-6 max-w-[44rem] border-y">
              <summary className="flex min-h-12 cursor-pointer items-center font-medium">
                {booking("reschedule.title")}
              </summary>
              <div className="pb-6">
                <p className="text-ink-soft mb-4">{booking("reschedule.lead")}</p>
                <ActionForm
                  action={rescheduleLessonAction}
                  className="flex flex-col gap-6"
                  hideOnSuccess
                >
                  <input type="hidden" name="lessonId" value={lesson.id} />
                  <SlotSection
                    tutorProfileId={lesson.tutorProfileId}
                    durationMinutes={durationMinutes}
                    ignoreLessonId={lesson.id}
                  />
                  <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
                    {booking("reschedule.submit")}
                  </SubmitButton>
                </ActionForm>
              </div>
            </details>
          ) : null}
          {canCancel ? (
            <div className="mt-6">
              <CancelLesson lesson={lesson} actor="guardian" />
            </div>
          ) : null}
          {canCancel && lesson.seriesId && seriesRemaining.length > 1 ? (
            <details className="border-line mt-6 max-w-[44rem] border-y">
              <summary className="flex min-h-12 cursor-pointer items-center font-medium">
                {booking("series.cancelTitle", { count: seriesRemaining.length })}
              </summary>
              <div className="pb-6">
                <p className="text-ink-soft mb-4">{booking("series.cancelLead", { hours })}</p>
                <ActionForm action={cancelSeriesAction} hideOnSuccess>
                  <input type="hidden" name="seriesId" value={lesson.seriesId} />
                  <SubmitButton variant="secondary" pendingLabel={common("actions.saving")}>
                    {booking("series.cancelSubmit", { count: seriesRemaining.length })}
                  </SubmitButton>
                </ActionForm>
              </div>
            </details>
          ) : null}
        </Section>
      ) : null}
      {user.role === "student" && isAhead && lesson.status === "confirmed" ? (
        <p className="text-ink-soft mt-8">{t("studentNotice")}</p>
      ) : null}

      <Section title={t("notesTitle")}>
        {notes.length === 0 ? (
          <p className="text-ink-soft">{t("notesEmpty")}</p>
        ) : (
          notes.map((note) => (
            <article key={note.id} className="max-w-measure">
              <p className="whitespace-pre-line">{note.body}</p>
              {note.homework ? (
                <>
                  <h3 className="mt-5 font-sans text-base font-semibold tracking-normal">
                    {t("homework")}
                  </h3>
                  <p className="mt-1 whitespace-pre-line">{note.homework}</p>
                </>
              ) : null}
            </article>
          ))
        )}
      </Section>

      {canReviewLesson(lesson.status) && can(user, { action: "review.create", lesson: parties }) ? (
        <Section title={review("title")}>
          {existingReview ? (
            <div className="max-w-measure">
              <p className="font-medium">{review("existing", { rating: existingReview.rating })}</p>
              <p className="mt-2 whitespace-pre-line">{existingReview.body}</p>
              <p className="text-ink-soft mt-2 text-sm">
                {domain(`reviewStatus.${existingReview.status}`)}
              </p>
            </div>
          ) : (
            <div className="max-w-[36rem]">
              <p className="text-ink-soft mb-6">{review("lead")}</p>
              <ActionForm action={createReviewAction} className="flex flex-col gap-6" hideOnSuccess>
                <input type="hidden" name="lessonId" value={lesson.id} />
                <FormSelectField name="rating" label={review("rating")} defaultValue="5">
                  {[5, 4, 3, 2, 1].map((rating) => (
                    <option key={rating} value={rating}>
                      {review("ratingOption", { rating })}
                    </option>
                  ))}
                </FormSelectField>
                <FormTextAreaField
                  name="body"
                  label={review("body")}
                  hint={review("bodyHint")}
                  maxLength={1500}
                  required
                />
                <SubmitButton pendingLabel={common("actions.sending")} className="self-start">
                  {review("submit")}
                </SubmitButton>
              </ActionForm>
            </div>
          )}
        </Section>
      ) : null}
    </>
  );
}
