import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import {
  buildLegalSections,
  fillLegalText,
  legalValues,
  type LegalBlock,
} from "@/features/marketing/legal-content";
import { LegalPage } from "@/features/marketing/legal-page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/legal/privacy", { locale: await getLocale() });
}

const SECTIONS = [
  "controller",
  "data",
  "purposes",
  "minors",
  "retention",
  "processors",
  "rights",
] as const;

export default async function Page() {
  const t = await getTranslations("public.legal.privacy");
  const sections = buildLegalSections(
    SECTIONS,
    (key) => t(`sections.${key as (typeof SECTIONS)[number]}`),
    t.raw("bodies") as Record<string, LegalBlock[]>,
  );
  return (
    <LegalPage
      title={t("title")}
      intro={fillLegalText(t.raw("intro") as string, legalValues())}
      sections={sections}
    />
  );
}
