import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { LessonList } from "@/features/lessons/components/lesson-list";
import {
  listPastLessons,
  listUpcomingLessons,
  type LessonSummary,
} from "@/features/lessons/queries";
import { resubmitApplicationAction } from "@/features/teach/actions";
import { requireTutorPage } from "@/features/teach/require-tutor";
import { getTutorProfile, listRules } from "@/features/teach/service";
import { Link } from "@/i18n/navigation";
import { ActionForm } from "@/ui/action-form";
import { ButtonLink } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Notice } from "@/ui/notice";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/teach", { locale: await getLocale() });
}

const hrefFor = (lesson: LessonSummary) =>
  ({ pathname: "/teach/lessons/[id]", params: { id: lesson.id } }) as const;

export default async function TeachOverviewPage() {
  const [user, t, common] = await Promise.all([
    requireTutorPage(),
    getTranslations("teach"),
    getTranslations("common.actions"),
  ]);
  const now = new Date();
  const scope = { tutorProfileId: user.tutorProfileId };
  const [profile, rules, upcoming, past] = await Promise.all([
    getTutorProfile(user.tutorProfileId),
    listRules(user.tutorProfileId),
    listUpcomingLessons(scope, now, 5),
    listPastLessons(scope, now, 50),
  ]);
  const toClose = past.filter((lesson) => lesson.status === "confirmed");
  const status = profile?.status ?? "draft";
  const firstName = user.fullName.split(" ")[0] ?? user.fullName;

  return (
    <>
      <AppPageHeader title={t("overview.title", { name: firstName })}>
        {status === "approved" && profile ? (
          <Link
            href={{ pathname: "/tutor/[slug]", params: { slug: profile.slug } }}
            className="link"
          >
            {t("overview.publicProfile")}
          </Link>
        ) : null}
      </AppPageHeader>

      {status !== "approved" ? (
        <Notice
          tone={status === "rejected" || status === "suspended" ? "error" : "info"}
          title={t(`status.${status}Title`)}
          className="max-w-measure mt-8"
        >
          <p>{t(`status.${status}Body`, { reason: profile?.rejectionReason ?? "" })}</p>
          {status === "rejected" || status === "draft" ? (
            <ActionForm action={resubmitApplicationAction} className="mt-4">
              {status === "rejected" ? <p className="mb-3">{t("status.rejectedHint")}</p> : null}
              <SubmitButton size="sm" pendingLabel={common("sending")}>
                {t("status.resubmit")}
              </SubmitButton>
            </ActionForm>
          ) : null}
        </Notice>
      ) : null}

      {rules.length === 0 ? (
        <Notice title={t("overview.noRulesTitle")} className="max-w-measure mt-8">
          <p>{t("overview.noRulesBody")}</p>
          <ButtonLink href="/teach/availability" size="sm" className="mt-4">
            {t("overview.setRules")}
          </ButtonLink>
        </Notice>
      ) : null}

      {toClose.length > 0 ? (
        <Section title={t("overview.toClose")}>
          <p className="text-ink-soft mb-4">{t("overview.toCloseBody")}</p>
          <LessonList lessons={toClose} counterpart="student" hrefFor={hrefFor} />
        </Section>
      ) : null}

      <Section title={t("overview.upcoming")}>
        {upcoming.length > 0 ? (
          <LessonList lessons={upcoming} counterpart="student" hrefFor={hrefFor} />
        ) : (
          <EmptyState title={t("overview.upcomingEmptyTitle")}>
            <p>{t("overview.upcomingEmptyBody")}</p>
          </EmptyState>
        )}
      </Section>
    </>
  );
}
