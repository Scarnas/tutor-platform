import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { createPromoCodeAction, setPromoCodeActiveAction } from "@/features/admin/actions";
import { listPromoCodes } from "@/features/promo/service";
import { formatDate, formatPrice } from "@/lib/format";
import { requirePermission } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { DataTable } from "@/ui/data-table";
import { FormSelectField, FormTextField } from "@/ui/form-fields";
import { AppPageHeader, Section } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/promo-codes", { locale: await getLocale() });
}

export default async function AdminPromoCodesPage() {
  await requirePermission({ action: "promo.manage" });
  const [t, common, locale, codes] = await Promise.all([
    getTranslations("admin.promoCodes"),
    getTranslations("common"),
    getLocale(),
    listPromoCodes(),
  ]);
  const now = new Date();
  const number = (value: number | string) => <span className="tabular">{value}</span>;

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />

      <div className="mt-8">
        {codes.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            minWidth="56rem"
            columns={[
              { label: t("columns.code") },
              { label: t("columns.discount"), align: "right" },
              { label: t("columns.validUntil") },
              { label: t("columns.used"), align: "right" },
              { label: t("columns.given"), align: "right" },
              { label: t("columns.status") },
              { label: t("columns.actions") },
            ]}
            rows={codes.map((code) => {
              const expired = code.validUntil !== null && code.validUntil <= now;
              return {
                key: code.id,
                cells: [
                  <span key="code" className="font-mono text-sm">
                    {code.code}
                  </span>,
                  number(
                    code.percentOff !== null
                      ? t("percent", { value: code.percentOff })
                      : formatPrice(code.amountOffCents ?? 0, locale),
                  ),
                  code.validUntil ? number(formatDate(code.validUntil, locale)) : t("noEnd"),
                  number(
                    code.maxRedemptions !== null
                      ? t("usedOf", { used: code.redemptions, max: code.maxRedemptions })
                      : code.redemptions,
                  ),
                  number(formatPrice(code.discountGivenCents, locale)),
                  <StatusLabel key="status" tone={code.active && !expired ? "neutral" : "muted"}>
                    {t(!code.active ? "inactive" : expired ? "expired" : "active")}
                  </StatusLabel>,
                  <ActionForm key="toggle" action={setPromoCodeActiveAction}>
                    <input type="hidden" name="promoCodeId" value={code.id} />
                    <input type="hidden" name="active" value={String(!code.active)} />
                    <SubmitButton
                      variant="secondary"
                      size="sm"
                      pendingLabel={common("actions.saving")}
                    >
                      {t(code.active ? "deactivate" : "activate")}
                    </SubmitButton>
                  </ActionForm>,
                ],
              };
            })}
          />
        )}
      </div>

      <Section title={t("newTitle")}>
        <ActionForm
          action={createPromoCodeAction}
          className="grid max-w-[44rem] grid-cols-1 gap-5 sm:grid-cols-2"
        >
          <FormTextField
            name="code"
            label={t("code")}
            hint={t("codeHint")}
            required
            maxLength={32}
            autoComplete="off"
            autoCapitalize="characters"
          />
          <FormSelectField name="kind" label={t("kind")} defaultValue="percent">
            <option value="percent">{t("kindPercent")}</option>
            <option value="amount">{t("kindAmount")}</option>
          </FormSelectField>
          <FormTextField
            name="value"
            type="number"
            min={1}
            step={1}
            label={t("value")}
            hint={t("valueHint")}
            required
          />
          <FormTextField
            name="validUntil"
            type="date"
            label={t("validUntil")}
            hint={t("validUntilHint")}
            optionalLabel={common("optional")}
          />
          <FormTextField
            name="maxRedemptions"
            type="number"
            min={1}
            step={1}
            label={t("maxRedemptions")}
            hint={t("maxRedemptionsHint")}
            optionalLabel={common("optional")}
          />
          <FormTextField
            name="perFamilyLimit"
            type="number"
            min={1}
            step={1}
            defaultValue={1}
            label={t("perFamilyLimit")}
            required
          />
          <div className="sm:col-span-2">
            <SubmitButton pendingLabel={common("actions.saving")}>{t("create")}</SubmitButton>
          </div>
        </ActionForm>
      </Section>
    </>
  );
}
