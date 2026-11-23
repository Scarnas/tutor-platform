import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { loginAction } from "@/features/auth/actions";
import { AuthPage } from "@/features/auth/components/auth-page";
import { isInternalPath, Link, redirect } from "@/i18n/navigation";
import { getSessionUser } from "@/server/auth/session";
import { HOME_ROUTE } from "@/server/authz/policy";
import { ActionForm } from "@/ui/action-form";
import { FormTextField } from "@/ui/form-fields";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/login", { locale: await getLocale() });
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const [{ next }, user, locale] = await Promise.all([searchParams, getSessionUser(), getLocale()]);
  if (user) redirect({ href: HOME_ROUTE[user.role], locale });

  const [t, fields] = await Promise.all([
    getTranslations("auth.login"),
    getTranslations("auth.fields"),
  ]);

  return (
    <AuthPage title={t("title")} lead={t("lead")}>
      <ActionForm action={loginAction} className="flex flex-col gap-6">
        {next && isInternalPath(next) ? <input type="hidden" name="next" value={next} /> : null}
        <FormTextField
          name="email"
          type="email"
          label={fields("email")}
          autoComplete="email"
          inputMode="email"
          required
        />
        <FormTextField
          name="password"
          type="password"
          label={fields("password")}
          autoComplete="current-password"
          required
        />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <SubmitButton pendingLabel={t("pending")}>{t("submit")}</SubmitButton>
          <Link href="/forgot-password" className="link flex min-h-11 items-center">
            {t("forgot")}
          </Link>
        </div>
      </ActionForm>
      <p className="border-line text-ink-soft mt-10 border-t pt-6">
        {t("noAccount")}{" "}
        <Link href="/register" className="link">
          {t("register")}
        </Link>
      </p>
    </AuthPage>
  );
}
