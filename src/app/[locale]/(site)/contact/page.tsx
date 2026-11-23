import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { site } from "@/config/site";
import { getPageMeta } from "@/content/meta";
import { sendContactMessageAction } from "@/features/contact/actions";
import { ActionForm } from "@/ui/action-form";
import { ButtonLink } from "@/ui/button";
import { FormTextAreaField, FormTextField } from "@/ui/form-fields";
import { DefinitionList, PageHeader } from "@/ui/page";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/contact", { locale: await getLocale() });
}

export default async function ContactPage() {
  const [t, cta, common] = await Promise.all([
    getTranslations("public.contact"),
    getTranslations("public.cta"),
    getTranslations("common.actions"),
  ]);
  const details = [
    { term: t("details.name"), value: site.legalEntity.name },
    { term: t("details.companyCode"), value: site.legalEntity.companyCode },
    { term: t("details.vatCode"), value: site.legalEntity.vatCode },
    { term: t("details.address"), value: site.legalEntity.address },
    { term: t("details.email"), value: site.contactEmail },
    { term: t("details.phone"), value: site.contactPhone },
  ].filter((item): item is { term: string; value: string } => item.value !== null);

  return (
    <div className="container-page pb-24">
      <PageHeader
        title={t("title")}
        lead={t("lead", { days: policy.requests.responseBusinessDays })}
      />
      <div className="grid grid-cols-1 gap-16 lg:grid-cols-12 lg:gap-8">
        <section aria-labelledby="form-title" className="lg:col-span-6">
          <h2 id="form-title" className="text-2xl">
            {t("formTitle")}
          </h2>
          <ActionForm
            action={sendContactMessageAction}
            className="mt-6 flex flex-col gap-6"
            successTitle={t("sentTitle")}
            hideOnSuccess
          >
            <FormTextField name="name" label={t("fields.name")} autoComplete="name" required />
            <FormTextField
              name="email"
              type="email"
              label={t("fields.email")}
              autoComplete="email"
              inputMode="email"
              required
            />
            <FormTextAreaField
              name="message"
              label={t("fields.message")}
              rows={7}
              maxLength={3000}
              required
            />
            <SubmitButton pendingLabel={common("sending")} className="self-start">
              {t("submit")}
            </SubmitButton>
          </ActionForm>
        </section>

        <div className="lg:col-span-4 lg:col-start-9">
          <section aria-labelledby="request-title">
            <h2 id="request-title" className="text-xl">
              {t("requestTitle")}
            </h2>
            <p className="text-ink-soft mt-3">{t("requestBody")}</p>
            <ButtonLink href="/request" variant="secondary" className="mt-5">
              {cta("request")}
            </ButtonLink>
          </section>
          <section aria-labelledby="details-title" className="border-line mt-12 border-t pt-8">
            <h2 id="details-title" className="text-xl">
              {t("detailsTitle")}
            </h2>
            {details.length > 0 ? (
              <DefinitionList stacked className="mt-4" items={details} />
            ) : (
              <p className="text-ink-soft mt-3">{t("detailsPending")}</p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
