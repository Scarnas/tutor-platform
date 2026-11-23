import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { subjectCatalog, TUTOR_LANGUAGES } from "@/content/subjects";
import { LEVELS } from "@/domain/levels";
import { submitTutorApplicationAction } from "@/features/applications/actions";
import { Link } from "@/i18n/navigation";
import { ActionForm } from "@/ui/action-form";
import {
  FormChoiceField,
  FormFieldset,
  FormSelectField,
  FormTextAreaField,
  FormTextField,
} from "@/ui/form-fields";
import { PageHeader } from "@/ui/page";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/become-a-tutor", { locale: await getLocale() });
}

const PROCESS = ["apply", "review", "publish"] as const;
const TERMS = ["rate", "schedule", "contact", "cancel"] as const;
const sectionTitle =
  "border-b border-line-strong pb-3 font-sans text-sm font-semibold tracking-normal";

export default async function BecomeTutorPage() {
  const [t, auth, domain, common] = await Promise.all([
    getTranslations("public.becomeTutor"),
    getTranslations("auth"),
    getTranslations("domain"),
    getTranslations("common"),
  ]);
  const { minHourlyRateCents, maxHourlyRateCents, agencyCommissionPercent } = policy.pricing;

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-8">
        <div className="lg:col-span-4">
          <section aria-labelledby="process-title">
            <h2 id="process-title" className="text-xl">
              {t("processTitle")}
            </h2>
            <ol className="mt-5 flex flex-col gap-6">
              {PROCESS.map((step, index) => (
                <li key={step} className="flex gap-4">
                  <span
                    aria-hidden
                    className="tabular font-display text-accent text-2xl leading-none"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <h3 className="font-sans text-base font-semibold tracking-normal">
                      {t(`process.${step}.title`)}
                    </h3>
                    <p className="text-ink-soft mt-1">{t(`process.${step}.body`)}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
          <section aria-labelledby="terms-title" className="border-line mt-12 border-t pt-8">
            <h2 id="terms-title" className="text-xl">
              {t("termsTitle")}
            </h2>
            <ul className="text-ink-soft mt-4 flex flex-col gap-3">
              {TERMS.map((term) => (
                <li key={term}>{t(`terms.${term}`, { commission: agencyCommissionPercent })}</li>
              ))}
            </ul>
          </section>
        </div>

        <section aria-labelledby="form-title" className="lg:col-span-6 lg:col-start-6">
          <h2 id="form-title" className="text-2xl">
            {t("formTitle")}
          </h2>
          <ActionForm
            action={submitTutorApplicationAction}
            className="mt-8 flex flex-col gap-6"
            successTitle={t("submittedTitle")}
            hideOnSuccess
          >
            <h3 className={sectionTitle}>{t("sections.account")}</h3>
            <FormTextField
              name="fullName"
              label={auth("fields.fullName")}
              autoComplete="name"
              required
            />
            <FormTextField
              name="email"
              type="email"
              label={auth("fields.email")}
              autoComplete="email"
              inputMode="email"
              required
            />
            <FormTextField
              name="phone"
              type="tel"
              label={auth("fields.phone")}
              autoComplete="tel"
              placeholder="+370 6"
              required
            />
            <FormTextField
              name="password"
              type="password"
              label={auth("fields.password")}
              hint={auth("fields.passwordHint", { min: policy.auth.minPasswordLength })}
              autoComplete="new-password"
              required
            />

            <h3 className={`${sectionTitle} mt-6`}>{t("sections.teaching")}</h3>
            <FormFieldset name="subjects" legend={t("fields.subjects")}>
              <div className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
                {subjectCatalog.map((subject) => (
                  <FormChoiceField
                    key={subject.key}
                    name="subjects[]"
                    value={subject.key}
                    label={domain(`subjects.${subject.key}`)}
                    showError={false}
                  />
                ))}
              </div>
            </FormFieldset>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <FormSelectField name="minLevel" label={t("fields.minLevel")} defaultValue="5">
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {domain("level", { level })}
                  </option>
                ))}
              </FormSelectField>
              <FormSelectField name="maxLevel" label={t("fields.maxLevel")} defaultValue="12">
                {LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {domain("level", { level })}
                  </option>
                ))}
              </FormSelectField>
            </div>
            <p className="text-ink-soft -mt-3 text-sm">{t("fields.levelsHint")}</p>
            <FormTextField
              name="hourlyRate"
              type="number"
              label={t("fields.hourlyRate")}
              hint={t("fields.hourlyRateHint")}
              min={minHourlyRateCents / 100}
              max={maxHourlyRateCents / 100}
              step={1}
              inputMode="numeric"
              required
            />
            <FormFieldset name="languages" legend={t("fields.languages")}>
              <div className="grid grid-cols-2 gap-x-6 sm:grid-cols-3">
                {TUTOR_LANGUAGES.map((language) => (
                  <FormChoiceField
                    key={language}
                    name="languages[]"
                    value={language}
                    label={domain(`languages.${language}`)}
                    defaultChecked={language === "lt"}
                    showError={false}
                  />
                ))}
              </div>
            </FormFieldset>
            <FormFieldset name="offersOnline" legend={t("fields.formats")}>
              <FormChoiceField
                name="offersOnline"
                label={domain("formats.online")}
                defaultChecked
                showError={false}
              />
              <FormChoiceField
                name="offersInPerson"
                label={domain("formats.in_person")}
                showError={false}
              />
            </FormFieldset>
            <FormTextField
              name="city"
              label={t("fields.city")}
              optionalLabel={common("optional")}
              hint={t("fields.cityHint")}
              autoComplete="address-level2"
            />

            <h3 className={`${sectionTitle} mt-6`}>{t("sections.about")}</h3>
            <FormTextAreaField
              name="education"
              label={t("fields.education")}
              hint={t("fields.educationHint")}
              maxLength={1500}
              required
            />
            <FormTextAreaField
              name="applicationNote"
              label={t("fields.applicationNote")}
              hint={t("fields.applicationNoteHint")}
              maxLength={2000}
              required
            />
            <FormChoiceField
              name="acceptTerms"
              required
              label={auth.rich("register.acceptTerms", {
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
            <SubmitButton pendingLabel={common("actions.sending")} className="self-start">
              {t("submit")}
            </SubmitButton>
          </ActionForm>
        </section>
      </div>
    </div>
  );
}
