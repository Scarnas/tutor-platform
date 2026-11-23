import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { CONSENT_COOKIE, CONSENT_MAX_AGE_SECONDS, META_PIXEL_COOKIE_DAYS } from "@/config/cookies";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { buildLegalSections, type LegalBlock } from "@/features/marketing/legal-content";
import { LegalPage } from "@/features/marketing/legal-page";
import { resetCookieChoice } from "@/features/shell/cookie-actions";
import { Button } from "@/ui/button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/legal/cookies", { locale: await getLocale() });
}

export default async function CookiesPage() {
  const t = await getTranslations("public.legal.cookies");
  const cookies = [
    {
      name: "tutorbase_session",
      purpose: t("session"),
      duration: t("sessionDuration", { days: policy.auth.sessionDays }),
    },
    {
      name: CONSENT_COOKIE,
      purpose: t("notice"),
      duration: t("noticeDuration", { days: CONSENT_MAX_AGE_SECONDS / 86_400 }),
    },
    {
      name: "_fbp",
      purpose: t("metaFbp"),
      duration: t("metaDuration", { days: META_PIXEL_COOKIE_DAYS }),
    },
    {
      name: "_fbc",
      purpose: t("metaFbc"),
      duration: t("metaDuration", { days: META_PIXEL_COOKIE_DAYS }),
    },
  ];

  return (
    <LegalPage
      title={t("title")}
      sections={buildLegalSections(
        ["manage", "changes"],
        (key) => t(`sections.${key as "manage" | "changes"}`),
        t.raw("bodies") as Record<string, LegalBlock[]>,
      )}
    >
      <section className="mt-10">
        <h2 className="text-2xl">{t("factsTitle")}</h2>
        <p className="text-ink-soft mt-3">{t("factsLead")}</p>
        <p className="text-ink-soft mt-3">
          {t("statistics", { months: policy.insights.retentionMonths })}
        </p>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[28rem] text-left">
            <thead className="border-line-strong text-ink-soft border-b text-sm">
              <tr>
                <th scope="col" className="py-3 pr-4 font-medium">
                  {t("columns.name")}
                </th>
                <th scope="col" className="py-3 pr-4 font-medium">
                  {t("columns.purpose")}
                </th>
                <th scope="col" className="py-3 font-medium">
                  {t("columns.duration")}
                </th>
              </tr>
            </thead>
            <tbody>
              {cookies.map((cookie) => (
                <tr key={cookie.name} className="align-top">
                  <th scope="row" className="py-3 pr-4 font-mono text-sm font-normal">
                    {cookie.name}
                  </th>
                  <td className="py-3 pr-4">{cookie.purpose}</td>
                  <td className="tabular py-3">{cookie.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <form action={resetCookieChoice} className="mt-6">
          <Button type="submit" variant="secondary" size="sm">
            {t("changeChoice")}
          </Button>
        </form>
      </section>
    </LegalPage>
  );
}
