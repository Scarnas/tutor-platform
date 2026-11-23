import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { verifyEmailAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { TokenGate } from "@/features/auth/components/token-gate";
import { ActionForm } from "@/ui/action-form";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/verify-email", { locale: await getLocale() });
}

/**
 * Confirmation needs a button press rather than happening on page load, so that mail scanners
 * which open every link do not use up the token.
 */
export default async function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const [{ token }, t] = await Promise.all([searchParams, getTranslations("auth.verify")]);
  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <TokenGate
        token={token}
        kind="email_verification"
        expired={{
          title: t("expiredTitle"),
          body: t("expired"),
          action: { label: t("toLogin"), href: "/login" },
        }}
      >
        {(validToken) => (
          <ActionForm action={verifyEmailAction}>
            <input type="hidden" name="token" value={validToken} />
            <SubmitButton pendingLabel={t("pending")}>{t("submit")}</SubmitButton>
          </ActionForm>
        )}
      </TokenGate>
    </AuthPage>
  );
}
