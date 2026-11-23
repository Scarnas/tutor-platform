import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getPageMeta } from "@/content/meta";
import { decideOnTutorAction } from "@/features/admin/actions";
import { getApplication, type TutorDecision } from "@/features/admin/tutors";
import { Link } from "@/i18n/navigation";
import { formatDateTime, formatPriceCompact } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { DataTable } from "@/ui/data-table";
import { FormTextAreaField } from "@/ui/form-fields";
import { DefinitionList } from "@/ui/page";
import { AppPageHeader, Section } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/admin/applications/[id]", { locale, params: routeParams });
}

export default async function AdminApplicationPage({ params }: Props) {
  const [, { id }, t, domain, common, locale] = await Promise.all([
    requireArea("admin"),
    params,
    getTranslations("admin.applications"),
    getTranslations("domain"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  if (!z.uuid().safeParse(id).success) notFound();
  const application = await getApplication(id);
  if (!application) notFound();
  const { profile, offers } = application;
  const text = (value: string | null) =>
    value ? (
      <p className="whitespace-pre-line">{value}</p>
    ) : (
      <span className="text-ink-soft">{t("empty_value")}</span>
    );

  const decisionForm = (
    decision: TutorDecision,
    label: string,
    variant: "primary" | "secondary" | "danger",
    hint?: string,
  ) => (
    <ActionForm action={decideOnTutorAction} className="max-w-[32rem]">
      <input type="hidden" name="tutorProfileId" value={profile.id} />
      <input type="hidden" name="decision" value={decision} />
      {hint ? <p className="text-ink-soft mb-4">{hint}</p> : null}
      <SubmitButton variant={variant} pendingLabel={common("saving")}>
        {label}
      </SubmitButton>
    </ActionForm>
  );

  return (
    <>
      <p className="pt-6">
        <Link href="/admin/applications" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <AppPageHeader title={application.name}>
        {profile.status === "approved" ? (
          <Link
            href={{ pathname: "/tutor/[slug]", params: { slug: profile.slug } }}
            className="link"
          >
            {t("publicProfile")}
          </Link>
        ) : null}
      </AppPageHeader>

      <DefinitionList
        className="mt-8 max-w-[48rem]"
        items={[
          {
            term: t("facts.status"),
            value: <StatusLabel>{domain(`tutorStatus.${profile.status}`)}</StatusLabel>,
          },
          ...(profile.rejectionReason
            ? [{ term: t("facts.rejection"), value: profile.rejectionReason }]
            : []),
          {
            term: t("facts.submitted"),
            value: profile.submittedAt
              ? formatDateTime(profile.submittedAt, locale)
              : t("empty_value"),
          },
          { term: t("facts.email"), value: application.email },
          { term: t("facts.emailVerified"), value: t(application.emailVerifiedAt ? "yes" : "no") },
          { term: t("facts.phone"), value: application.phone ?? t("empty_value") },
          {
            term: t("facts.formats"),
            value: [
              profile.offersOnline ? domain("formats.online") : null,
              profile.offersInPerson
                ? `${domain("formats.in_person")} (${profile.city ?? ""})`
                : null,
            ]
              .filter(Boolean)
              .join(", "),
          },
          {
            term: t("facts.languages"),
            value: profile.languages.map((language) => domain(`languages.${language}`)).join(", "),
          },
          { term: t("facts.note"), value: text(profile.applicationNote) },
          { term: t("facts.education"), value: text(profile.education) },
          { term: t("facts.headline"), value: text(profile.headline) },
          { term: t("facts.bio"), value: text(profile.bio) },
        ]}
      />

      <Section title={t("offersTitle")}>
        <div className="max-w-[48rem]">
          <DataTable
            minWidth="30rem"
            columns={[
              { label: domain("columns.subject") },
              { label: domain("columns.levels") },
              { label: domain("columns.exams") },
              { label: domain("columns.rate"), align: "right" },
            ]}
            rows={offers.map((offer) => ({
              key: offer.subjectId,
              cells: [
                domain(`subjects.${offer.subjectKey}`),
                domain("levelRange", { min: offer.minLevel, max: offer.maxLevel }),
                offer.examTracks.map((track) => domain(`examTracks.${track}`)).join(", "),
                <span key="rate" className="tabular">
                  {formatPriceCompact(offer.hourlyRateCents, locale)}
                </span>,
              ],
            }))}
          />
        </div>
      </Section>

      <Section title={t("decisionTitle")}>
        {profile.status === "pending" ? (
          <div className="flex flex-col gap-10">
            {decisionForm("approve", t("approve"), "primary", t("approveHint"))}
            <ActionForm action={decideOnTutorAction} className="flex max-w-[32rem] flex-col gap-5">
              <h3 className="font-sans text-lg font-semibold tracking-normal">
                {t("rejectTitle")}
              </h3>
              <input type="hidden" name="tutorProfileId" value={profile.id} />
              <input type="hidden" name="decision" value="reject" />
              <FormTextAreaField
                name="reason"
                label={t("reason")}
                hint={t("reasonHint")}
                rows={4}
                required
              />
              <SubmitButton variant="danger" pendingLabel={common("saving")} className="self-start">
                {t("reject")}
              </SubmitButton>
            </ActionForm>
          </div>
        ) : profile.status === "approved" ? (
          decisionForm("suspend", t("suspend"), "danger", t("suspendHint"))
        ) : profile.status === "suspended" ? (
          decisionForm("reinstate", t("reinstate"), "secondary")
        ) : (
          <p className="text-ink-soft">{domain(`tutorStatus.${profile.status}`)}</p>
        )}
      </Section>
    </>
  );
}
