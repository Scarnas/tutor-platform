import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { LessonList } from "@/features/lessons/components/lesson-list";
import {
  listPastLessons,
  listUpcomingLessons,
  type LessonSummary,
} from "@/features/lessons/queries";
import { requireTutorPage } from "@/features/teach/require-tutor";
import { AppPageHeader, Section } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/teach/lessons", { locale: await getLocale() });
}

const hrefFor = (lesson: LessonSummary) =>
  ({ pathname: "/teach/lessons/[id]", params: { id: lesson.id } }) as const;

export default async function TeachLessonsPage() {
  const [user, t] = await Promise.all([requireTutorPage(), getTranslations("teach.lessons")]);
  const scope = { tutorProfileId: user.tutorProfileId };
  const now = new Date();
  const [upcoming, past] = await Promise.all([
    listUpcomingLessons(scope, now),
    listPastLessons(scope, now),
  ]);

  return (
    <>
      <AppPageHeader title={t("title")} />
      <Section title={t("upcoming")}>
        {upcoming.length > 0 ? (
          <LessonList lessons={upcoming} counterpart="student" hrefFor={hrefFor} />
        ) : (
          <p className="text-ink-soft">{t("empty")}</p>
        )}
      </Section>
      <Section title={t("past")}>
        {past.length > 0 ? (
          <LessonList lessons={past} counterpart="student" hrefFor={hrefFor} />
        ) : (
          <p className="text-ink-soft">{t("empty")}</p>
        )}
      </Section>
    </>
  );
}
