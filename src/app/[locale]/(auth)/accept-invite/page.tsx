import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { acceptInviteAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { TokenGate } from "@/features/auth/components/token-gate";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/accept-invite", { locale: await getLocale() });
}

export default async function AcceptInvitePage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t, verify] = await Promise.all([
    searchParams,
    getTranslations("auth.invite"),
    getTranslations("auth.verify"),
  ]);
  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <TokenGate
        token={token}
        kind="student_invite"
        expired={{
          title: t("expiredTitle"),
          body: t("expired"),
          action: { label: verify("toLogin"), href: "/login" },
        }}
      >
        {(validToken) => (
          <NewPasswordForm
            action={acceptInviteAction}
            token={validToken}
            submitLabel={t("submit")}
          />
        )}
      </TokenGate>
    </AuthPage>
  );
}
