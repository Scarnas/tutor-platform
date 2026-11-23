import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getPageMeta } from "@/content/meta";
import { matchRequestAction, updateRequestAction } from "@/features/admin/actions";
import { getRequest, suggestTutors } from "@/features/admin/requests";
import { Link } from "@/i18n/navigation";
import { formatDateTime, formatPriceCompact } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { FormSelectField, FormTextAreaField } from "@/ui/form-fields";
import { DefinitionList } from "@/ui/page";
import { AppPageHeader, Section } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const [routeParams, locale] = await Promise.all([params, getLocale()]);
  return getPageMeta("/admin/requests/[id]", { locale, params: routeParams });
}

export default async function AdminRequestPage({ params }: Props) {
  const [, { id }, t, domain, common, locale] = await Promise.all([
    requireArea("admin"),
    params,
    getTranslations("admin.requests"),
    getTranslations("domain"),
    getTranslations("common"),
    getLocale(),
  ]);
  if (!z.uuid().safeParse(id).success) notFound();
  const request = await getRequest(id);
  if (!request) notFound();
  const suggestions = request.status === "closed" ? [] : await suggestTutors(request);

  return (
    <>
      <p className="pt-6">
        <Link href="/admin/requests" className="link flex min-h-11 w-fit items-center text-sm">
          {t("back")}
        </Link>
      </p>
      <AppPageHeader
        title={t("detailTitle", {
          subject: domain(`subjects.${request.subjectKey}`),
          level: domain("levelShort", { level: request.level }),
        })}
      />
      <DefinitionList
        className="mt-8 max-w-[48rem]"
        items={[
          {
            term: t("facts.status"),
            value: <StatusLabel>{domain(`requestStatus.${request.status}`)}</StatusLabel>,
          },
          { term: t("facts.received"), value: formatDateTime(request.createdAt, locale) },
          { term: t("facts.contact"), value: request.contactName },
          { term: t("facts.email"), value: request.contactEmail },
          { term: t("facts.phone"), value: request.contactPhone },
          { term: t("facts.account"), value: t(request.guardianId ? "hasAccount" : "noAccount") },
          { term: t("facts.goal"), value: domain(`goals.${request.goal}`) },
          {
            term: t("facts.format"),
            value: `${domain(`formats.${request.format}`)}${request.city ? ` (${request.city})` : ""}`,
          },
          {
            term: t("facts.schedule"),
            value: (
              <ul>
                {request.scheduleSlots.map((slot) => (
                  <li key={slot}>{domain(`scheduleSlots.${slot}`)}</li>
                ))}
              </ul>
            ),
          },
          ...(request.message
            ? [
                {
                  term: t("facts.message"),
                  value: <p className="whitespace-pre-line">{request.message}</p>,
                },
              ]
            : []),
        ]}
      />

      {request.status === "closed" ? null : (
        <Section title={t("suggestionsTitle")}>
          <p className="max-w-measure text-ink-soft mb-5">{t("suggestionsLead")}</p>
          {suggestions.length === 0 ? (
            <p>{t("suggestionsEmpty")}</p>
          ) : (
            <ul className="border-line max-w-[48rem] border-t">
              {suggestions.map((tutor) => {
                const chosen = request.matchedTutorProfileId === tutor.tutorProfileId;
                return (
                  <li
                    key={tutor.tutorProfileId}
                    className="border-line flex flex-wrap items-center justify-between gap-4 border-b py-4"
                  >
                    <div>
                      <p>
                        <Link
                          href={{ pathname: "/tutor/[slug]", params: { slug: tutor.slug } }}
                          className="link font-medium"
                        >
                          {tutor.name}
                        </Link>
                        <span className="tabular text-ink-soft">
                          {", "}
                          {domain("perHour", {
                            price: formatPriceCompact(tutor.hourlyRateCents, locale),
                          })}
                        </span>
                      </p>
                      <p className="tabular text-ink-soft text-sm">
                        {t("slotsMatched", {
                          matched: tutor.matchedSlots,
                          total: request.scheduleSlots.length,
                        })}
                        {tutor.reasons
                          .filter((reason) => !reason.startsWith("schedule"))
                          .map((reason) => `; ${t(`reasons.${reason}`)}`)
                          .join("")}
                      </p>
                    </div>
                    {chosen ? (
                      <StatusLabel tone="positive">{t("matchedNow")}</StatusLabel>
                    ) : (
                      <ActionForm action={matchRequestAction}>
                        <input type="hidden" name="requestId" value={request.id} />
                        <input type="hidden" name="tutorProfileId" value={tutor.tutorProfileId} />
                        <SubmitButton
                          size="sm"
                          variant="secondary"
                          pendingLabel={common("actions.saving")}
                          aria-label={t("matchLabel", { name: tutor.name })}
                        >
                          {t("match")}
                        </SubmitButton>
                      </ActionForm>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Section>
      )}

      <Section title={t("manageTitle")}>
        <ActionForm action={updateRequestAction} className="flex max-w-[32rem] flex-col gap-6">
          <input type="hidden" name="requestId" value={request.id} />
          <FormSelectField name="status" label={t("status")} defaultValue="">
            <option value="">{t("statusOptions.keep")}</option>
            <option value="in_review">{t("statusOptions.in_review")}</option>
            <option value="closed">{t("statusOptions.closed")}</option>
          </FormSelectField>
          <FormTextAreaField
            name="adminNote"
            label={t("adminNote")}
            hint={t("adminNoteHint")}
            defaultValue={request.adminNote ?? ""}
            rows={4}
          />
          <SubmitButton pendingLabel={common("actions.saving")} className="self-start">
            {common("actions.save")}
          </SubmitButton>
        </ActionForm>
      </Section>
    </>
  );
}
