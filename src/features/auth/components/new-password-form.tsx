import { getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { ActionForm } from "@/ui/action-form";
import { FormTextField } from "@/ui/form-fields";
import type { FormState } from "@/ui/form-state";
import { SubmitButton } from "@/ui/submit-button";

/** The two-field form used both to reset a password and to accept a student invitation. */
export async function NewPasswordForm({
  action,
  token,
  submitLabel,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  token: string;
  submitLabel: string;
}) {
  const [t, common] = await Promise.all([
    getTranslations("auth.fields"),
    getTranslations("common.actions"),
  ]);
  return (
    <ActionForm action={action} className="flex flex-col gap-6">
      <input type="hidden" name="token" value={token} />
      <FormTextField
        name="password"
        type="password"
        label={t("newPassword")}
        hint={t("passwordHint", { min: policy.auth.minPasswordLength })}
        autoComplete="new-password"
        required
      />
      <FormTextField
        name="passwordConfirm"
        type="password"
        label={t("passwordConfirm")}
        autoComplete="new-password"
        required
      />
      <SubmitButton pendingLabel={common("saving")} className="self-start">
        {submitLabel}
      </SubmitButton>
    </ActionForm>
  );
}
