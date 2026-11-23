import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/how-it-works", { locale: await getLocale() });
}

const SECTIONS = [
  { key: "request", paragraphs: ["a", "b"] },
  { key: "match", paragraphs: ["a", "b"] },
  { key: "booking", paragraphs: ["a", "b", "c"] },
  { key: "lesson", paragraphs: ["a", "b"] },
  { key: "changes", paragraphs: ["a", "b"] },
  { key: "after", paragraphs: ["a"] },
] as const;

export default async function HowItWorksPage() {
  const [t, cta] = await Promise.all([
    getTranslations("public.howItWorks"),
    getTranslations("public.cta"),
  ]);
  const values = {
    days: policy.requests.responseBusinessDays,
    durations: policy.booking.lessonDurationsMinutes.join(", "),
    hold: policy.booking.paymentHoldMinutes,
    hours: policy.cancellation.freeUntilHoursBefore,
    reminders: policy.reminders.hoursBefore.join(" ir "),
  };

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <ol className="border-line border-t">
        {SECTIONS.map((section, index) => (
          <li
            key={section.key}
            className="border-line grid grid-cols-1 gap-x-8 gap-y-3 border-b py-10 md:grid-cols-12 md:py-14"
          >
            <div className="flex items-baseline gap-4 md:col-span-4">
              <span aria-hidden className="tabular font-display text-accent text-3xl leading-none">
                {index + 1}
              </span>
              <h2 className="text-2xl">{t(`sections.${section.key}.title`)}</h2>
            </div>
            <div className="max-w-measure md:col-span-7 md:col-start-6">
              {section.paragraphs.map((paragraph, paragraphIndex) => (
                <p
                  key={paragraph}
                  className={paragraphIndex > 0 ? "text-ink-soft mt-4" : "text-lg"}
                >
                  {t(`sections.${section.key}.paragraphs.${paragraph}`, values)}
                </p>
              ))}
            </div>
          </li>
        ))}
      </ol>
      <div className="mt-12 flex flex-col gap-3 sm:flex-row">
        <ButtonLink href="/request">{cta("request")}</ButtonLink>
        <ButtonLink href="/tutors" variant="secondary">
          {cta("browseTutors")}
        </ButtonLink>
      </div>
    </div>
  );
}
