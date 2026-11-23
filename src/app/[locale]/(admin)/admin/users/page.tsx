import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { adjustCreditAction, setUserSuspendedAction } from "@/features/admin/actions";
import { listUsers } from "@/features/admin/reports";
import { formatDate } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { Button } from "@/ui/button";
import { DataTable } from "@/ui/data-table";
import { TextField } from "@/ui/field";
import { FormTextField } from "@/ui/form-fields";
import { AppPageHeader } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/users", { locale: await getLocale() });
}

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const [, { q }, t, domain, common, locale] = await Promise.all([
    requireArea("admin"),
    searchParams,
    getTranslations("admin.users"),
    getTranslations("domain"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  const users = await listUsers(q);

  return (
    <>
      <AppPageHeader title={t("title")} />
      <form method="get" role="search" className="mt-8 flex max-w-[32rem] items-end gap-4">
        <TextField
          name="q"
          type="search"
          label={t("search")}
          defaultValue={q ?? ""}
          className="flex-1"
        />
        <Button type="submit" variant="secondary">
          {t("searchSubmit")}
        </Button>
      </form>

      <div className="mt-8">
        {users.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            minWidth="52rem"
            columns={[
              { label: t("columns.name") },
              { label: t("columns.role") },
              { label: t("columns.status") },
              { label: t("columns.created") },
              { label: t("columns.actions") },
            ]}
            rows={users.map((user) => ({
              key: user.id,
              cells: [
                <span key="name">
                  {user.fullName}
                  <span className="text-ink-soft block text-sm">{user.email}</span>
                </span>,
                domain(`roles.${user.role}`),
                <StatusLabel key="status" tone={user.status === "active" ? "neutral" : "muted"}>
                  {domain(`userStatus.${user.status}`)}
                </StatusLabel>,
                <span key="created" className="tabular whitespace-nowrap">
                  {formatDate(user.createdAt, locale)}
                </span>,
                <div key="actions" className="flex flex-col items-start gap-1">
                  {user.role === "admin" ? null : (
                    <ActionForm action={setUserSuspendedAction}>
                      <input type="hidden" name="userId" value={user.id} />
                      <input
                        type="hidden"
                        name="suspended"
                        value={String(user.status === "active")}
                      />
                      <SubmitButton variant="quiet" size="sm" pendingLabel={common("saving")}>
                        {t(user.status === "active" ? "suspend" : "reinstate")}
                      </SubmitButton>
                    </ActionForm>
                  )}
                  {user.guardianId ? (
                    <details>
                      <summary className="link flex min-h-11 cursor-pointer items-center text-sm">
                        {t("creditTitle")}
                      </summary>
                      <ActionForm
                        action={adjustCreditAction}
                        className="flex w-72 flex-col gap-4 py-3"
                      >
                        <input type="hidden" name="guardianId" value={user.guardianId} />
                        <FormTextField
                          id={`amount-${user.id}`}
                          name="amount"
                          label={t("creditAmount")}
                          hint={t("creditAmountHint")}
                          inputMode="decimal"
                          required
                        />
                        <FormTextField
                          id={`note-${user.id}`}
                          name="note"
                          label={t("creditNote")}
                          hint={t("creditNoteHint")}
                          required
                        />
                        <SubmitButton size="sm" variant="secondary" pendingLabel={common("saving")}>
                          {t("creditSubmit")}
                        </SubmitButton>
                      </ActionForm>
                    </details>
                  ) : null}
                </div>,
              ],
            }))}
          />
        )}
      </div>
    </>
  );
}
