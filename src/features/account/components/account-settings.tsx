import { getTranslations } from "next-intl/server";
import type { SessionUser } from "@/server/auth/session";
import { ActionForm } from "@/ui/action-form";
import { buttonStyles } from "@/ui/button";
import { TextField } from "@/ui/field";
import { FormChoiceField, FormTextField } from "@/ui/form-fields";
import { Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";
import { deleteAccountAction, updateProfileAction } from "../actions";

/** Contact details, data export and account deletion. Used by every role's settings page. */
export async function AccountSettings({
  user,
  phone,
}: {
  user: SessionUser;
  phone: string | null;
}) {
  const [t, auth, common] = await Promise.all([
    getTranslations("account.settings"),
    getTranslations("auth.fields"),
    getTranslations("common"),
  ]);

  return (
    <>
      <Section title={t("profileTitle")}>
        <div className="max-w-[32rem]">
          <ActionForm action={updateProfileAction} className="flex flex-col gap-6">
            <TextField
              name="email"
              label={t("email")}
              hint={t("emailHint")}
              value={user.email}
              readOnly
            />
            <FormTextField
              name="fullName"
              label={auth("fullName")}
              defaultValue={user.fullName}
              autoComplete="name"
              required
            />
            <FormTextField
              name="phone"
              type="tel"
              label={auth("phone")}
              optionalLabel={common("optional")}
              defaultValue={phone ?? ""}
              autoComplete="tel"
            />
            <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
              {common("actions.save")}
            </SubmitButton>
          </ActionForm>
        </div>
      </Section>

      <Section title={t("exportTitle")}>
        <p className="max-w-measure text-ink-soft">{t("exportBody")}</p>
        <a
          href="/api/account/export"
          download
          className={buttonStyles({ variant: "secondary", size: "sm", className: "mt-5" })}
        >
          {t("export")}
        </a>
      </Section>

      {user.role === "admin" ? null : (
        <Section title={t("deleteTitle")}>
          <p className="max-w-measure text-ink-soft">{t("deleteBody")}</p>
          <div className="mt-6 max-w-[32rem]">
            <ActionForm action={deleteAccountAction} className="flex flex-col gap-6">
              <FormTextField
                name="password"
                type="password"
                label={t("deletePassword")}
                autoComplete="current-password"
                required
              />
              <FormChoiceField name="confirm" label={t("deleteConfirm")} required />
              <SubmitButton variant="danger" pendingLabel={t("deleting")} className="self-start">
                {t("delete")}
              </SubmitButton>
            </ActionForm>
          </div>
        </Section>
      )}
    </>
  );
}
