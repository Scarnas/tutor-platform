import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { forgotPasswordAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { Link } from "@/i18n/navigation";
import { ActionForm } from "@/ui/action-form";
import { FormTextField } from "@/ui/form-fields";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/forgot-password", { locale: await getLocale() });
}

export default async function ForgotPasswordPage() {
  const [t, fields, common] = await Promise.all([
    getTranslations("auth.forgot"),
    getTranslations("auth.fields"),
    getTranslations("common.actions"),
  ]);

  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <ActionForm
        action={forgotPasswordAction}
        className="flex flex-col gap-6"
        successTitle={t("sentTitle")}
        hideOnSuccess
      >
        <FormTextField
          name="email"
          type="email"
          label={fields("email")}
          autoComplete="email"
          inputMode="email"
          required
        />
        <SubmitButton pendingLabel={common("sending")} className="self-start">
          {t("submit")}
        </SubmitButton>
      </ActionForm>
      <p className="border-line mt-10 border-t pt-6">
        <Link href="/login" className="link">
          {t("back")}
        </Link>
      </p>
    </AuthPage>
  );
}
