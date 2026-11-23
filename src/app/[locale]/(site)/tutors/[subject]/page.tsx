import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { getPageMeta } from "@/content/meta";
import { getSubjectPageContent } from "@/content/page-content";
import { subjectBySlug } from "@/content/subjects";
import { TutorDirectory } from "@/features/tutors/components/tutor-directory";
import { parseTutorFilters } from "@/features/tutors/filters";
import { ContentSlots } from "@/ui/content-slots";
import { PageHeader } from "@/ui/page";

type Props = {
  params: Promise<{ subject: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [{ subject: slug }, locale, domain] = await Promise.all([
    params,
    getLocale(),
    getTranslations("domain"),
  ]);
  const subject = subjectBySlug(slug);
  if (!subject) return {};
  return getPageMeta("/tutors/[subject]", {
    locale,
    params: { subject: slug },
    values: { subject: domain(`subjects.${subject.key}`) },
    override: getSubjectPageContent(subject.key, locale).meta,
  });
}

export default async function SubjectTutorsPage({ params, searchParams }: Props) {
  const [{ subject: slug }, rawFilters, locale, t, domain, faq] = await Promise.all([
    params,
    searchParams,
    getLocale(),
    getTranslations("public.tutors"),
    getTranslations("domain"),
    getTranslations("public.faq"),
  ]);
  const subject = subjectBySlug(slug);
  if (!subject) notFound();

  const content = getSubjectPageContent(subject.key, locale);
  const filters = { ...parseTutorFilters(rawFilters), subject: slug };

  return (
    <div className="container-page pb-24">
      <PageHeader
        title={t("subjectTitle", { subject: domain(`subjects.${subject.key}`) })}
        lead={content.intro ?? t("subjectLead")}
      />
      <TutorDirectory
        filters={filters}
        route={{ pathname: "/tutors/[subject]", params: { subject: slug } }}
        fixedSubject
      />
      <ContentSlots content={content} faqTitle={faq("title")} />
    </div>
  );
}
