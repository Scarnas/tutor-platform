import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { env } from "@/config/env";
import { siteTitleTemplate } from "@/content/meta";
import { CookieNotice } from "@/features/shell/cookie-notice";
import { routing } from "@/i18n/routing";
import { sans } from "../fonts";
import "../globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(env.APP_URL),
  title: { default: "TutorBase", template: siteTitleTemplate },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: "#fffaf3",
  colorScheme: "light",
};

export default async function LocaleLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  const t = await getTranslations("common");

  return (
    <html lang={locale} className={sans.variable}>
      <body className="bg-paper text-ink flex min-h-dvh flex-col antialiased">
        <a
          href="#turinys"
          className="focus-visible:bg-surface sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-3 focus-visible:left-3 focus-visible:z-30 focus-visible:px-4 focus-visible:py-3"
        >
          {t("skipToContent")}
        </a>
        {/* Locale only: every string is rendered on the server, so no catalogue is sent. */}
        <NextIntlClientProvider messages={null}>
          {children}
          <CookieNotice />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
