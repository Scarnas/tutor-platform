import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { EXAM_TRACKS } from "@/domain/levels";
import { listSubjectOverview, type SubjectOverview } from "@/features/tutors/queries";
import { Link } from "@/i18n/navigation";
import { formatPriceCompact } from "@/lib/format";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/subjects", { locale: await getLocale() });
}

const CATEGORIES = ["school", "university"] as const;

export default async function SubjectsPage() {
  const [t, pub, domain, locale, subjects] = await Promise.all([
    getTranslations("public.subjects"),
    getTranslations("public"),
    getTranslations("domain"),
    getLocale(),
    listSubjectOverview(),
  ]);

  const renderSubject = (subject: SubjectOverview) => (
    <li key={subject.key}>
      <Link
        href={{ pathname: "/tutors/[subject]", params: { subject: subject.slug } }}
        aria-label={t("viewTutors", { subject: domain(`subjects.${subject.key}`) })}
        className="group grid min-h-14 grid-cols-1 items-baseline gap-x-6 gap-y-1 py-3 sm:grid-cols-[1fr_auto_8rem]"
      >
        <span className="font-display decoration-accent text-xl underline-offset-4 group-hover:underline md:text-2xl">
          {domain(`subjects.${subject.key}`)}
        </span>
        <span className="tabular text-ink-soft text-sm">
          {pub("tutorCount", { count: subject.tutorCount })}
        </span>
        <span className="tabular text-ink text-sm sm:text-right">
          {subject.fromRateCents !== null
            ? t("from", { price: formatPriceCompact(subject.fromRateCents, locale) })
            : ""}
        </span>
      </Link>
    </li>
  );

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-7">
          {CATEGORIES.map((category) => (
            <section key={category} aria-labelledby={`category-${category}`} className="mb-14">
              <h2
                id={`category-${category}`}
                className="border-line-strong border-b pb-3 font-sans text-sm font-semibold tracking-normal"
              >
                {domain(`subjectCategories.${category}`)}
              </h2>
              <ul>
                {subjects.filter((subject) => subject.category === category).map(renderSubject)}
              </ul>
            </section>
          ))}
        </div>

        <aside className="lg:col-span-4 lg:col-start-9">
          <section aria-labelledby="exams-title">
            <h2 id="exams-title" className="text-xl">
              {t("exams.title")}
            </h2>
            <p className="text-ink-soft mt-3">{t("exams.lead")}</p>
            <dl className="mt-5 flex flex-col gap-4">
              {EXAM_TRACKS.map((track) => (
                <div key={track}>
                  <dt className="font-medium">{domain(`examTracks.${track}`)}</dt>
                  <dd className="text-ink-soft text-sm">{domain(`examTracksLong.${track}`)}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section aria-labelledby="missing-title" className="border-line mt-12 border-t pt-8">
            <h2 id="missing-title" className="text-xl">
              {t("missing.title")}
            </h2>
            <p className="text-ink-soft mt-3">{t("missing.body")}</p>
            <ButtonLink href="/contact" variant="secondary" className="mt-5">
              {pub("contact.cta")}
            </ButtonLink>
          </section>
        </aside>
      </div>
    </div>
  );
}
