import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { getSessionUser } from "@/server/auth/session";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/request/sent", { locale: await getLocale() });
}

export default async function RequestSentPage() {
  const [t, user] = await Promise.all([getTranslations("public.request.sent"), getSessionUser()]);
  const steps = user ? (["review", "match"] as const) : (["review", "match", "account"] as const);

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <section aria-labelledby="next-title" className="max-w-measure">
        <h2 id="next-title" className="text-2xl">
          {t("nextTitle")}
        </h2>
        <ol className="marker:text-accent mt-5 flex list-decimal flex-col gap-3 pl-5 text-lg">
          {steps.map((step) => (
            <li key={step}>{t(`steps.${step}`, { days: policy.requests.responseBusinessDays })}</li>
          ))}
        </ol>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          {user ? null : <ButtonLink href="/register">{t("register")}</ButtonLink>}
          <ButtonLink href="/" variant="secondary">
            {t("home")}
          </ButtonLink>
        </div>
      </section>
    </div>
  );
}
