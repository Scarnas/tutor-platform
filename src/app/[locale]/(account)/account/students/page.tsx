import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { canHaveOwnLogin } from "@/domain/consent";
import { LEVELS } from "@/domain/levels";
import {
  archiveStudentAction,
  createStudentAction,
  inviteStudentAction,
  updateStudentAction,
} from "@/features/account/actions";
import { listStudents, type StudentListItem } from "@/features/account/students";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { EmptyState } from "@/ui/empty-state";
import {
  FormChoiceField,
  FormSelectField,
  FormTextAreaField,
  FormTextField,
} from "@/ui/form-fields";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account/students", { locale: await getLocale() });
}

async function LevelSelect({ defaultValue }: { defaultValue?: number }) {
  const [t, domain] = await Promise.all([
    getTranslations("account.students.fields"),
    getTranslations("domain"),
  ]);
  return (
    <FormSelectField name="level" label={t("level")} defaultValue={defaultValue ?? ""} required>
      <option value="" disabled>
        {domain("chooseOption")}
      </option>
      {LEVELS.map((level) => (
        <option key={level} value={level}>
          {domain("level", { level })}
        </option>
      ))}
    </FormSelectField>
  );
}

async function StudentCard({ student }: { student: StudentListItem }) {
  const [t, domain, common] = await Promise.all([
    getTranslations("account.students"),
    getTranslations("domain"),
    getTranslations("common"),
  ]);
  const age = policy.consent.minimumStudentLoginAge;
  const mayHaveLogin = canHaveOwnLogin(student.birthYear, new Date(), age);
  const summaryClass = "flex min-h-12 cursor-pointer items-center font-medium";

  return (
    <li className="border-line border-b py-6">
      <h3 className="text-xl">{student.firstName}</h3>
      <p className="tabular text-ink-soft mt-1">
        {domain("level", { level: student.level })}, {student.birthYear}
      </p>

      <details className="mt-3">
        <summary className={summaryClass}>{t("editTitle")}</summary>
        <div className="max-w-[32rem] pt-2 pb-4">
          <ActionForm action={updateStudentAction} className="flex flex-col gap-6">
            <input type="hidden" name="studentProfileId" value={student.id} />
            <FormTextField
              id={`firstName-${student.id}`}
              name="firstName"
              label={t("fields.firstName")}
              defaultValue={student.firstName}
              required
            />
            <LevelSelect defaultValue={student.level} />
            <FormTextAreaField
              id={`learningNotes-${student.id}`}
              name="learningNotes"
              label={t("fields.learningNotes")}
              optionalLabel={common("optional")}
              hint={t("fields.learningNotesHint")}
              defaultValue={student.learningNotes ?? ""}
              rows={3}
            />
            <SubmitButton pendingLabel={common("actions.saving")} size="sm" className="self-start">
              {common("actions.save")}
            </SubmitButton>
          </ActionForm>
          <ActionForm action={archiveStudentAction} className="border-line mt-8 border-t pt-6">
            <input type="hidden" name="studentProfileId" value={student.id} />
            <p className="text-ink-soft mb-4 text-sm">{t("removeHint")}</p>
            <SubmitButton variant="danger" size="sm" pendingLabel={common("actions.saving")}>
              {t("remove")}
            </SubmitButton>
          </ActionForm>
        </div>
      </details>

      <details>
        <summary className={summaryClass}>{t("loginTitle")}</summary>
        <div className="max-w-[32rem] pt-2 pb-4">
          {student.loginEmail ? (
            <p>{t("loginActive", { email: student.loginEmail })}</p>
          ) : mayHaveLogin ? (
            <>
              <p className="text-ink-soft mb-5">{t("loginInviteLead")}</p>
              <ActionForm
                action={inviteStudentAction}
                className="flex flex-col gap-6"
                hideOnSuccess
              >
                <input type="hidden" name="studentProfileId" value={student.id} />
                <FormTextField
                  id={`email-${student.id}`}
                  name="email"
                  type="email"
                  label={t("inviteEmail")}
                  autoComplete="off"
                  required
                />
                <SubmitButton
                  pendingLabel={common("actions.sending")}
                  size="sm"
                  className="self-start"
                >
                  {t("invite")}
                </SubmitButton>
              </ActionForm>
            </>
          ) : (
            <p className="text-ink-soft">{t("loginTooYoung", { age })}</p>
          )}
        </div>
      </details>
    </li>
  );
}

export default async function StudentsPage() {
  const [user, t, common] = await Promise.all([
    requireArea("guardian"),
    getTranslations("account.students"),
    getTranslations("common"),
  ]);
  const students = user.guardianId ? await listStudents(user.guardianId) : [];

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />
      <div className="mt-10">
        {students.length > 0 ? (
          <ul className="border-line border-t">
            {students.map((student) => (
              <StudentCard key={student.id} student={student} />
            ))}
          </ul>
        ) : (
          <EmptyState title={t("emptyTitle")}>
            <p>{t("emptyBody")}</p>
          </EmptyState>
        )}
      </div>

      <Section title={t("addTitle")}>
        <div className="max-w-[32rem]">
          <ActionForm action={createStudentAction} className="flex flex-col gap-6">
            <FormTextField
              name="firstName"
              label={t("fields.firstName")}
              autoComplete="off"
              required
            />
            <LevelSelect />
            <FormTextField
              name="birthYear"
              type="number"
              label={t("fields.birthYear")}
              hint={t("fields.birthYearHint")}
              inputMode="numeric"
              placeholder="2012"
              required
            />
            <FormTextAreaField
              name="learningNotes"
              label={t("fields.learningNotes")}
              optionalLabel={common("optional")}
              hint={t("fields.learningNotesHint")}
              rows={3}
            />
            <FormChoiceField name="guardianConsent" label={t("fields.guardianConsent")} />
            <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
              {t("add")}
            </SubmitButton>
          </ActionForm>
        </div>
      </Section>
    </>
  );
}
