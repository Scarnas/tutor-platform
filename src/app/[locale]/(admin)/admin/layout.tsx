import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AppShell } from "@/features/shell/app-shell";
import { requireArea } from "@/server/authz/guard";

const SECTIONS = [
  "requests",
  "applications",
  "lessons",
  "payments",
  "reviews",
  "users",
  "promo-codes",
  "reports",
] as const;

export default async function AdminLayout({ children }: { children: ReactNode }) {
  const [user, t] = await Promise.all([requireArea("admin"), getTranslations("admin")]);
  return (
    <AppShell
      areaLabel={t("areaLabel")}
      userName={user.fullName}
      nav={[
        { href: "/admin", label: t("nav.overview") },
        ...SECTIONS.map((section) => ({
          href: `/admin/${section}` as const,
          label: t(`nav.${section}`),
        })),
      ]}
    >
      {children}
    </AppShell>
  );
}
