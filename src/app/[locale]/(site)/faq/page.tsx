import { CaretDownIcon } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/faq", { locale: await getLocale() });
}

const GROUPS = [
  { key: "tutors", items: ["match", "choose", "change", "contact"] },
  { key: "lessons", items: ["online", "length", "cancel", "tutorCancels"] },
  { key: "account", items: ["student", "data", "review"] },
] as const;

export default async function FaqPage() {
  const [t, contact] = await Promise.all([
    getTranslations("public.faq"),
    getTranslations("public.contact"),
  ]);
  const values = {
    durations: policy.booking.lessonDurationsMinutes.join(", "),
    hours: policy.cancellation.freeUntilHoursBefore,
    age: policy.consent.minimumStudentLoginAge,
  };

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      {GROUPS.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`faq-${group.key}`}
          className="border-line grid grid-cols-1 gap-x-8 gap-y-2 border-t py-10 md:grid-cols-12"
        >
          <h2 id={`faq-${group.key}`} className="text-2xl md:col-span-4">
            {t(`groups.${group.key}.title`)}
          </h2>
          <div className="md:col-span-7 md:col-start-6">
            {group.items.map((item) => (
              <details key={item} className="group border-line border-b last:border-b-0">
                <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                  {t(`groups.${group.key}.items.${item}.q`)}
                  <CaretDownIcon
                    size={20}
                    aria-hidden
                    className="text-ink-soft shrink-0 transition-transform duration-200 ease-out group-open:rotate-180"
                  />
                </summary>
                <p className="max-w-measure text-ink-soft pb-6">
                  {t(`groups.${group.key}.items.${item}.a`, values)}
                </p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <div className="border-line border-t pt-10">
        <ButtonLink href="/contact" variant="secondary">
          {contact("cta")}
        </ButtonLink>
      </div>
    </div>
  );
}
