import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { getPageMeta } from "@/content/meta";
import { buyPackageAction } from "@/features/account/actions";
import { getBalanceCents } from "@/features/billing/ledger";
import { listLedger } from "@/features/billing/service";
import { formatDate, formatPrice, formatPriceCompact } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { db } from "@/server/db/client";
import { getPaymentProvider } from "@/server/payments";
import { ActionForm } from "@/ui/action-form";
import { Notice } from "@/ui/notice";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/account/balance", { locale: await getLocale() });
}

export default async function BalancePage() {
  const [user, t, common, locale] = await Promise.all([
    requireArea("guardian"),
    getTranslations("account.balance"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  if (!user.guardianId) return null;
  const [balance, ledger] = await Promise.all([
    getBalanceCents(db, user.guardianId),
    listLedger(user.guardianId),
  ]);
  const cardsEnabled = getPaymentProvider() !== null;

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />
      <p className="text-ink-soft mt-8 text-sm">{t("current")}</p>
      <p className="tabular font-display text-4xl">{formatPrice(balance, locale)}</p>

      <Section title={t("topUpTitle")}>
        {cardsEnabled ? (
          <ul className="border-line max-w-[44rem] border-t">
            {policy.packages.map((offer) => {
              const bonus = offer.creditCents - offer.priceCents;
              return (
                <li
                  key={offer.key}
                  className="border-line flex flex-wrap items-center justify-between gap-4 border-b py-4"
                >
                  <div>
                    <p className="tabular">
                      {t("offer", {
                        price: formatPriceCompact(offer.priceCents, locale),
                        credit: formatPriceCompact(offer.creditCents, locale),
                      })}
                    </p>
                    {bonus > 0 ? (
                      <p className="tabular text-positive text-sm">
                        {t("offerBonus", { bonus: formatPriceCompact(bonus, locale) })}
                      </p>
                    ) : null}
                  </div>
                  <ActionForm action={buyPackageAction}>
                    <input type="hidden" name="offerKey" value={offer.key} />
                    <SubmitButton variant="secondary" size="sm" pendingLabel={common("saving")}>
                      {t("buy", { price: formatPriceCompact(offer.priceCents, locale) })}
                    </SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        ) : (
          <Notice className="max-w-measure">{t("cardUnavailable")}</Notice>
        )}
      </Section>

      <Section title={t("historyTitle")}>
        {ledger.length === 0 ? (
          <p className="text-ink-soft">{t("historyEmpty")}</p>
        ) : (
          <div className="max-w-[44rem] overflow-x-auto">
            <table className="w-full min-w-[26rem] text-left">
              <thead className="border-line-strong text-ink-soft border-b text-sm">
                <tr>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("columns.date")}
                  </th>
                  <th scope="col" className="py-3 pr-4 font-medium">
                    {t("columns.reason")}
                  </th>
                  <th scope="col" className="py-3 text-right font-medium">
                    {t("columns.amount")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ledger.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="tabular py-3 pr-4 whitespace-nowrap">
                      {formatDate(entry.createdAt, locale)}
                    </td>
                    <td className="py-3 pr-4">
                      {t(`reasons.${entry.reason}`)}
                      {entry.note ? (
                        <span className="text-ink-soft block text-sm">{entry.note}</span>
                      ) : null}
                    </td>
                    <td className="tabular py-3 text-right whitespace-nowrap">
                      {entry.deltaCents > 0 ? "+" : ""}
                      {formatPrice(entry.deltaCents, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}
