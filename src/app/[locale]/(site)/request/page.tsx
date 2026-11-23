import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { subjectCatalog, subjectBySlug } from "@/content/subjects";
import { LEVELS, REQUEST_GOALS, UNIVERSITY_LEVEL } from "@/domain/levels";
import { SCHEDULE_SLOTS } from "@/domain/schedule-slots";
import { submitRequestAction } from "@/features/requests/actions";
import { RequestWizard } from "@/features/requests/components/request-wizard";
import { SubjectLevelFields } from "@/features/requests/components/subject-level-fields";
import { REQUEST_FORMATS, REQUEST_STEPS } from "@/features/requests/schema";
import { Link } from "@/i18n/navigation";
import { getSessionUser } from "@/server/auth/session";
import { ActionForm } from "@/ui/action-form";
import { FormChoiceField, FormFieldset, FormTextAreaField, FormTextField } from "@/ui/form-fields";
import { PageHeader } from "@/ui/page";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/request", { locale: await getLocale() });
}

const legendClass = "mb-6 font-display text-2xl text-ink outline-none";

export default async function RequestPage({
  searchParams,
}: {
  searchParams: Promise<{ dalykas?: string }>;
}) {
  const [{ dalykas }, t, domain, common, user] = await Promise.all([
    searchParams,
    getTranslations("public.request"),
    getTranslations("domain"),
    getTranslations("common"),
    getSessionUser(),
  ]);
  const preselected = dalykas ? subjectBySlug(dalykas)?.key : undefined;
  const total = REQUEST_STEPS.length;

  const steps = [
    <fieldset key="subject" className="flex flex-col gap-6">
      <legend tabIndex={-1} className={legendClass}>
        {t("steps.subject.legend")}
      </legend>
      <SubjectLevelFields
        subjects={subjectCatalog.map((subject) => ({
          value: subject.key,
          label: domain(`subjects.${subject.key}`),
          university: subject.category === "university",
        }))}
        levels={LEVELS.map((level) => ({
          value: String(level),
          label: domain("level", { level }),
        }))}
        universityLevel={UNIVERSITY_LEVEL}
        defaultSubject={preselected ?? ""}
        labels={{
          subject: t("fields.subject"),
          level: t("fields.level"),
          choose: t("fields.choose"),
          levelUniversity: t("fields.levelUniversity"),
        }}
      />
    </fieldset>,

    <FormFieldset
      key="goal"
      name="goal"
      legend={t("steps.goal.legend")}
      legendClassName={legendClass}
    >
      {REQUEST_GOALS.map((goal) => (
        <FormChoiceField
          key={goal}
          type="radio"
          name="goal"
          value={goal}
          label={domain(`goals.${goal}`)}
          showError={false}
          required
        />
      ))}
      <FormTextAreaField
        name="message"
        label={t("fields.message")}
        optionalLabel={common("optional")}
        hint={t("fields.messageHint")}
        maxLength={1500}
        className="mt-4"
      />
    </FormFieldset>,

    <FormFieldset
      key="format"
      name="format"
      legend={t("steps.format.legend")}
      legendClassName={legendClass}
    >
      {REQUEST_FORMATS.map((format) => (
        <FormChoiceField
          key={format}
          type="radio"
          name="format"
          value={format}
          label={domain(`formats.${format}`)}
          showError={false}
          required
        />
      ))}
      <FormTextField
        name="city"
        label={t("fields.city")}
        optionalLabel={common("optional")}
        hint={t("fields.cityHint")}
        autoComplete="address-level2"
        className="mt-4"
      />
    </FormFieldset>,

    <FormFieldset
      key="schedule"
      name="scheduleSlots"
      legend={t("steps.schedule.legend")}
      legendClassName={legendClass}
      hint={t("steps.schedule.hint")}
    >
      {SCHEDULE_SLOTS.map((slot) => (
        <FormChoiceField
          key={slot}
          name="scheduleSlots[]"
          value={slot}
          label={domain(`scheduleSlots.${slot}`)}
          showError={false}
        />
      ))}
    </FormFieldset>,

    <fieldset key="contact" className="flex flex-col gap-6">
      <legend tabIndex={-1} className={legendClass}>
        {t("steps.contact.legend")}
      </legend>
      <FormTextField
        name="contactName"
        label={t("fields.contactName")}
        hint={t("fields.contactNameHint")}
        defaultValue={user?.fullName}
        autoComplete="name"
        required
      />
      <FormTextField
        name="contactEmail"
        type="email"
        label={t("fields.contactEmail")}
        defaultValue={user?.email}
        autoComplete="email"
        inputMode="email"
        required
      />
      <FormTextField
        name="contactPhone"
        type="tel"
        label={t("fields.contactPhone")}
        autoComplete="tel"
        placeholder="+370 6"
        required
      />
      <FormChoiceField
        name="privacyConsent"
        required
        label={t.rich("fields.privacyConsent", {
          privacy: (chunks) => (
            <Link href="/legal/privacy" className="link">
              {chunks}
            </Link>
          ),
        })}
      />
    </fieldset>,
  ];

  return (
    <div className="container-page pb-24">
      <PageHeader title={t("title")} lead={t("lead")} />
      <div className="max-w-[36rem]">
        <ActionForm action={submitRequestAction} className="flex flex-col gap-8">
          <RequestWizard
            steps={steps}
            labels={{
              progress: steps.map((_, index) => t("progress", { step: index + 1, total })),
              back: t("back"),
              next: t("next"),
              submit: t("submit"),
              pending: common("actions.sending"),
            }}
          />
        </ActionForm>
      </div>
    </div>
  );
}
