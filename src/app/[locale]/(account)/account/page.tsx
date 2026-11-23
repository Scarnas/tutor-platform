import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { familyLessonScope } from "@/features/account/scope";
import { listStudents } from "@/features/account/students";
import { getBalanceCents } from "@/features/billing/ledger";
import { LessonList } from "@/features/lessons/components/lesson-list";
import { listUpcomingLessons } from "@/features/lessons/queries";
import { listGuardianRequests } from "@/features/requests/queries";
import { Link } from "@/i18n/navigation";
import { formatPrice } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { db } from "@/server/db/client";
import { ButtonLink } from "@/ui/button";
import { EmptyState } from "@/ui/empty-state";
import { Notice } from "@/ui/notice";
import { AppPageHeader, Section } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account", { locale: await getLocale() });
}

export default async function AccountOverviewPage() {
  const [user, t, cta, domain, locale] = await Promise.all([
    requireArea("guardian", "student"),
    getTranslations("account.overview"),
    getTranslations("public.cta"),
    getTranslations("domain"),
    getLocale(),
  ]);
  const scope = familyLessonScope(user);
  const guardianId = user.guardianId;
  const [upcoming, students, balance, requests] = await Promise.all([
    scope ? listUpcomingLessons(scope, new Date(), 5) : [],
    guardianId ? listStudents(guardianId) : [],
    guardianId ? getBalanceCents(db, guardianId) : 0,
    guardianId ? listGuardianRequests(guardianId) : [],
  ]);
  const matched = requests.filter((request) => request.status === "matched" && request.tutorSlug);
  const pending = requests.length - matched.length;
  const firstName = user.fullName.split(" ")[0] ?? user.fullName;

  return (
    <>
      <AppPageHeader
        title={t("title", { name: firstName })}
        lead={guardianId ? undefined : t("studentLead")}
      />

      {guardianId && students.length === 0 ? (
        <Notice title={t("needStudentTitle")} className="max-w-measure mt-8">
          <p>{t("needStudentBody")}</p>
          <ButtonLink href="/account/students" size="sm" className="mt-4">
            {t("addStudent")}
          </ButtonLink>
        </Notice>
      ) : null}

      {matched.length > 0 ? (
        <Section title={t("matched")}>
          <ul className="border-line border-t">
            {matched.map((request) => (
              <li
                key={request.id}
                className="border-line flex flex-wrap items-center justify-between gap-4 border-b py-4"
              >
                <p>
                  {t("matchedBody", {
                    subject: domain(`subjects.${request.subjectKey}`),
                    tutor: request.tutorName ?? "",
                  })}
                </p>
                <ButtonLink
                  href={{ pathname: "/book/[slug]", params: { slug: request.tutorSlug ?? "" } }}
                  size="sm"
                >
                  {t("chooseTime")}
                </ButtonLink>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
      {pending > 0 ? (
        <p className="text-ink-soft mt-6">{t("pendingRequests", { count: pending })}</p>
      ) : null}

      <Section
        title={t("upcoming")}
        action={
          <Link href="/account/lessons" className="link text-sm">
            {t("allLessons")}
          </Link>
        }
      >
        {upcoming.length > 0 ? (
          <LessonList
            lessons={upcoming}
            counterpart="tutor"
            hrefFor={(lesson) => ({ pathname: "/account/lessons/[id]", params: { id: lesson.id } })}
          />
        ) : (
          <EmptyState
            title={t("upcomingEmptyTitle")}
            action={
              guardianId ? (
                <div className="flex flex-col gap-3 sm:flex-row">
                  <ButtonLink href="/tutors">{cta("browseTutors")}</ButtonLink>
                  <ButtonLink href="/request" variant="secondary">
                    {cta("request")}
                  </ButtonLink>
                </div>
              ) : undefined
            }
          >
            <p>{t(guardianId ? "upcomingEmptyBody" : "upcomingEmptyStudent")}</p>
          </EmptyState>
        )}
      </Section>

      {guardianId ? (
        <Section
          title={t("balance")}
          action={
            <Link href="/account/balance" className="link text-sm">
              {t("topUp")}
            </Link>
          }
        >
          <p className="tabular font-display text-3xl">{formatPrice(balance, locale)}</p>
        </Section>
      ) : null}
    </>
  );
}
