import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { resetPasswordAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { NewPasswordForm } from "@/features/auth/components/new-password-form";
import { TokenGate } from "@/features/auth/components/token-gate";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/reset-password", { locale: await getLocale() });
}

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t] = await Promise.all([searchParams, getTranslations("auth.reset")]);
  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <TokenGate
        token={token}
        kind="password_reset"
        expired={{
          title: t("expiredTitle"),
          body: t("expired"),
          action: { label: t("requestNew"), href: "/forgot-password" },
        }}
      >
        {(validToken) => (
          <NewPasswordForm
            action={resetPasswordAction}
            token={validToken}
            submitLabel={t("submit")}
          />
        )}
      </TokenGate>
    </AuthPage>
  );
}
