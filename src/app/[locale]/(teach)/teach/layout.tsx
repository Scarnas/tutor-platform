import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/app-shell";
import { requireArea } from "@/server/authz/guard";

export default async function TeachLayout({ children }: { children: ReactNode }) {
  const [user, t] = await Promise.all([requireArea("tutor"), getTranslations("teach")]);
  return (
    <AppShell
      areaLabel={t("areaLabel")}
      userName={user.fullName}
      nav={[
        { href: "/teach", label: t("nav.overview") },
        { href: "/teach/availability", label: t("nav.availability") },
        { href: "/teach/lessons", label: t("nav.lessons") },
        { href: "/teach/earnings", label: t("nav.earnings") },
        { href: "/teach/profile", label: t("nav.profile") },
      ]}
    >
      {children}
    </AppShell>
  );
}
