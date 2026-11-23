import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { familyLessonScope } from "@/features/account/scope";
import { LessonList } from "@/features/lessons/components/lesson-list";
import {
  listPastLessons,
  listUpcomingLessons,
  type LessonSummary,
} from "@/features/lessons/queries";
import { requireArea } from "@/server/authz/guard";
import { ButtonLink } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { AppPageHeader, Section } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account/lessons", { locale: await getLocale() });
}

const hrefFor = (lesson: LessonSummary) =>
  ({ pathname: "/account/lessons/[id]", params: { id: lesson.id } }) as const;

export default async function AccountLessonsPage() {
  const [user, t, overview] = await Promise.all([
    requireArea("guardian", "student"),
    getTranslations("account.lessons"),
    getTranslations("account.overview"),
  ]);
  const scope = familyLessonScope(user);
  const now = new Date();
  const [upcoming, past] = scope
    ? await Promise.all([listUpcomingLessons(scope, now), listPastLessons(scope, now)])
    : [[], []];

  return (
    <>
      <AppPageHeader title={t("title")}>
        {user.guardianId ? (
          <ButtonLink href="/tutors" size="sm">
            {t("book")}
          </ButtonLink>
        ) : null}
      </AppPageHeader>
      <Section title={t("upcoming")}>
        {upcoming.length > 0 ? (
          <LessonList lessons={upcoming} counterpart="tutor" hrefFor={hrefFor} />
        ) : (
          <EmptyState title={overview("upcomingEmptyTitle")}>
            <p>{overview(user.guardianId ? "upcomingEmptyBody" : "upcomingEmptyStudent")}</p>
          </EmptyState>
        )}
      </Section>
      <Section title={t("past")}>
        {past.length > 0 ? (
          <LessonList lessons={past} counterpart="tutor" hrefFor={hrefFor} />
        ) : (
          <p className="text-ink-soft">{t("pastEmpty")}</p>
        )}
      </Section>
    </>
  );
}
