import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { policy } from "@/config/policy";
import { PageHeader } from "@/ui/page";
import type { LegalSection } from "./legal-content";

/**
 * The frame for a legal page: title, the edition date (the consent document version users
 * accept), an optional intro, then each section as paragraphs and bulleted lists.
 */
export async function LegalPage({
  title,
  intro,
  sections,
  children,
}: {
  title: string;
  intro?: string;
  sections: LegalSection[];
  children?: ReactNode;
}) {
  const t = await getTranslations("public.legal");
  return (
    <div className="container-page pb-24">
      <PageHeader title={title} />
      {/* Legal wording follows Lithuanian drafting conventions, dashes included. */}
      <div className="max-w-measure" data-legal-text>
        <p className="text-ink-soft text-sm">
          {t("updated", { date: policy.consent.documentVersion })}
        </p>
        {intro ? <p className="mt-4">{intro}</p> : null}
        {children}
        {sections.map((section) => (
          <section key={section.title} className="mt-10">
            <h2 className="text-2xl">{section.title}</h2>
            {section.blocks.map((block) =>
              typeof block === "string" ? (
                <p key={block} className="text-ink-soft mt-3">
                  {block}
                </p>
              ) : (
                <ul key={block.join("\n")} className="text-ink-soft mt-3 list-disc space-y-2 pl-5">
                  {block.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              ),
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
