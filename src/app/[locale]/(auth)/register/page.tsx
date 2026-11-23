import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { registerAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { Link } from "@/i18n/navigation";
import { ActionForm } from "@/ui/action-form";
import { FormChoiceField, FormTextField } from "@/ui/form-fields";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/register", { locale: await getLocale() });
}

export default async function RegisterPage() {
  const [t, fields, common] = await Promise.all([
    getTranslations("auth.register"),
    getTranslations("auth.fields"),
    getTranslations("common"),
  ]);

  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <ActionForm
        action={registerAction}
        className="flex flex-col gap-6"
        successTitle={t("checkInboxTitle")}
        hideOnSuccess
      >
        <FormTextField name="fullName" label={fields("fullName")} autoComplete="name" required />
        <FormTextField
          name="email"
          type="email"
          label={fields("email")}
          autoComplete="email"
          inputMode="email"
          required
        />
        <FormTextField
          name="phone"
          type="tel"
          label={fields("phone")}
          optionalLabel={common("optional")}
          hint={fields("phoneHint")}
          autoComplete="tel"
          placeholder="+370 6"
        />
        <FormTextField
          name="password"
          type="password"
          label={fields("password")}
          hint={fields("passwordHint", { min: policy.auth.minPasswordLength })}
          autoComplete="new-password"
          required
        />
        <FormChoiceField
          name="acceptTerms"
          required
          label={t.rich("acceptTerms", {
            terms: (chunks) => (
              <Link href="/legal/terms" className="link">
                {chunks}
              </Link>
            ),
            privacy: (chunks) => (
              <Link href="/legal/privacy" className="link">
                {chunks}
              </Link>
            ),
          })}
        />
        <SubmitButton pendingLabel={t("pending")} className="self-start">
          {t("submit")}
        </SubmitButton>
      </ActionForm>
      <div className="border-line text-ink-soft mt-10 flex flex-col gap-2 border-t pt-6">
        <p>
          {t("hasAccount")}{" "}
          <Link href="/login" className="link">
            {t("login")}
          </Link>
        </p>
        <p>
          {t.rich("tutorHint", {
            link: (chunks) => (
              <Link href="/become-a-tutor" className="link">
                {chunks}
              </Link>
            ),
          })}
        </p>
      </div>
    </AuthPage>
  );
}
