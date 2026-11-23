import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { TutorDirectory } from "@/features/tutors/components/tutor-directory";
import { parseTutorFilters } from "@/features/tutors/filters";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/tutors", { locale: await getLocale() });
}

export default async function TutorsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [filters, t] = await Promise.all([
    searchParams.then(parseTutorFilters),
    getTranslations("public.tutors"),
  ]);
  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <TutorDirectory filters={filters} route={{ pathname: "/tutors" }} />
    </div>
  );
}
