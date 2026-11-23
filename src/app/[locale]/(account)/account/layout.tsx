import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AppShell, type AreaNavItem } from "@/features/shell/app-shell";
import { requireArea } from "@/server/authz/guard";

export default async function AccountLayout({ children }: { children: ReactNode }) {
  const [user, t] = await Promise.all([
    requireArea("guardian", "student"),
    getTranslations("account"),
  ]);

  const nav: AreaNavItem[] = [
    { href: "/account", label: t("nav.overview") },
    { href: "/account/lessons", label: t("nav.lessons") },
  ];
  if (user.role === "guardian") {
    nav.push(
      { href: "/account/students", label: t("nav.students") },
      { href: "/account/balance", label: t("nav.balance") },
      { href: "/account/invoices", label: t("nav.invoices") },
    );
  }
  nav.push({ href: "/account/settings", label: t("nav.settings") });

  return (
    <AppShell areaLabel={t("areaLabel")} userName={user.fullName} nav={nav}>
      {children}
    </AppShell>
  );
}
