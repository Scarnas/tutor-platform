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
  return getPageMeta("/legal/terms", { locale: await getLocale() });
}

const SECTIONS = [
  "parties",
  "service",
  "accounts",
  "booking",
  "cancellation",
  "conduct",
  "tutors",
  "liability",
  "disputes",
] as const;

export default async function Page() {
  const t = await getTranslations("public.legal.terms");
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
