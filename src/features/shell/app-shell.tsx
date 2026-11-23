import { getTranslations } from "next-intl/server";
import type { ComponentProps, ReactNode } from "react";
import { logoutAction } from "@/features/auth/actions";
import type { Link } from "@/i18n/navigation";
import { AreaNav } from "./area-nav";
import { Wordmark } from "./wordmark";

type LinkHref = ComponentProps<typeof Link>["href"];
export type AreaNavItem = { href: LinkHref; label: string };

/**
 * The frame of the signed-in areas: wordmark, who is signed in, sign out, and the area's
 * section navigation as a horizontally scrollable row.
 */
export async function AppShell({
  areaLabel,
  userName,
  nav,
  children,
}: {
  areaLabel: string;
  userName: string;
  nav: AreaNavItem[];
  children: ReactNode;
}) {
  const t = await getTranslations("common.nav");
  return (
    <>
      <header className="border-line bg-paper border-b" data-print-hidden>
        <div className="container-page flex h-16 items-center justify-between gap-4">
          <Wordmark label={t("home")} />
          <div className="flex items-center gap-4">
            <span className="text-ink-soft hidden max-w-[16rem] truncate text-sm sm:block">
              {userName}
            </span>
            <form action={logoutAction}>
              <button
                type="submit"
                className="text-ink decoration-line-strong hover:decoration-ink flex min-h-11 items-center text-sm underline underline-offset-4"
              >
                {t("logout")}
              </button>
            </form>
          </div>
        </div>
        <AreaNav label={areaLabel} items={nav} />
      </header>
      <main id="turinys" className="container-page flex-1 pb-24">
        {children}
      </main>
    </>
  );
}
