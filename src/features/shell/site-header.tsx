import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getSessionUser } from "@/server/auth/session";
import { HOME_ROUTE } from "@/server/authz/policy";
import { ButtonLink } from "@/ui/button";
import { MobileMenu } from "./mobile-menu";
import { primaryNav } from "./nav-items";
import { Wordmark } from "./wordmark";

export async function SiteHeader() {
  const [t, user] = await Promise.all([getTranslations("common.nav"), getSessionUser()]);
  const accountLink = user
    ? ({ href: HOME_ROUTE[user.role], label: t("account") } as const)
    : ({ href: "/login", label: t("login") } as const);

  return (
    <header className="border-line bg-paper border-b" data-print-hidden>
      <div className="container-page flex h-16 items-center justify-between gap-6 lg:h-18">
        <Wordmark label={t("home")} />

        <nav aria-label={t("label")} className="hidden items-center gap-7 lg:flex">
          {primaryNav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="text-ink decoration-line-strong flex min-h-11 items-center text-base underline-offset-8 hover:underline"
            >
              {t(item.label)}
            </Link>
          ))}
        </nav>

        <div className="hidden items-center gap-5 lg:flex">
          <Link
            href={accountLink.href}
            className="text-ink decoration-line-strong flex min-h-11 items-center text-base underline-offset-8 hover:underline"
          >
            {accountLink.label}
          </Link>
          <ButtonLink href="/request" size="sm">
            {t("request")}
          </ButtonLink>
        </div>

        <MobileMenu labels={{ open: t("openMenu"), close: t("closeMenu"), title: t("menuTitle") }}>
          <nav aria-label={t("label")} className="flex flex-col">
            {[
              ...primaryNav.map((item) => ({ href: item.href, label: t(item.label) })),
              accountLink,
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="border-line font-display text-ink flex min-h-14 items-center border-b text-2xl"
              >
                {item.label}
              </Link>
            ))}
          </nav>
          <ButtonLink href="/request" className="mt-8 w-full">
            {t("request")}
          </ButtonLink>
        </MobileMenu>
      </div>
    </header>
  );
}
