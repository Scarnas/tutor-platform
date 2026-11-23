import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { primaryNav } from "./nav-items";
import { Wordmark } from "./wordmark";

type LinkHref = ComponentProps<typeof Link>["href"];

function FooterColumn({
  title,
  links,
}: {
  title: string;
  links: readonly { href: LinkHref; label: string }[];
}) {
  return (
    <div>
      <h2 className="text-ink font-sans text-sm font-semibold tracking-normal">{title}</h2>
      <ul className="mt-2">
        {links.map((link) => (
          <li key={link.label}>
            <Link
              href={link.href}
              className="text-ink-soft hover:text-accent flex min-h-11 items-center text-base underline-offset-4 hover:underline"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export async function SiteFooter() {
  const [t, nav] = await Promise.all([
    getTranslations("common.footer"),
    getTranslations("common.nav"),
  ]);

  return (
    <footer aria-label={t("label")} className="bg-sunken mt-auto" data-print-hidden>
      <div className="container-page grid grid-cols-1 gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[5fr_2fr_2fr_3fr]">
        <div>
          <Wordmark label={nav("home")} />
          <p className="text-ink-soft mt-3 max-w-[38ch] text-base">{t("about")}</p>
        </div>
        <FooterColumn
          title={t("service")}
          links={primaryNav.map((item) => ({ href: item.href, label: nav(item.label) }))}
        />
        <FooterColumn
          title={t("agency")}
          links={[
            { href: "/become-a-tutor", label: t("becomeTutor") },
            { href: "/contact", label: t("contact") },
          ]}
        />
        <FooterColumn
          title={t("legal")}
          links={[
            { href: "/legal/privacy", label: t("privacy") },
            { href: "/legal/terms", label: t("terms") },
            { href: "/legal/cookies", label: t("cookies") },
          ]}
        />
      </div>
      <div className="container-page">
        <p className="border-line text-ink-soft border-t py-5 text-sm">
          {t("copyright", { year: new Date().getFullYear() })}
        </p>
      </div>
    </footer>
  );
}
