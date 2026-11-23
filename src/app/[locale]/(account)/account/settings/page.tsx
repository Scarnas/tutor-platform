import { eq } from "drizzle-orm";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { AccountSettings } from "@/features/account/components/account-settings";
import { requireArea } from "@/server/authz/guard";
import { db } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { AppPageHeader } from "@/ui/section";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account/settings", { locale: await getLocale() });
}

export default async function SettingsPage() {
  const [user, t] = await Promise.all([
    requireArea("guardian", "student"),
    getTranslations("account.settings"),
  ]);
  const [profile] = await db
    .select({ phone: users.phone })
    .from(users)
    .where(eq(users.id, user.userId));

  return (
    <>
      <AppPageHeader title={t("title")} />
      <AccountSettings user={user} phone={profile?.phone ?? null} />
    </>
  );
}
