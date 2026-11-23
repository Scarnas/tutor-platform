import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { reviewTutorPhotoAction } from "@/features/admin/actions";
import { listApplications } from "@/features/admin/tutors";
import { listPendingPhotos } from "@/features/tutors/photos";
import { Link } from "@/i18n/navigation";
import { formatDate } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { DataTable } from "@/ui/data-table";
import { ActionForm } from "@/ui/action-form";
import { DemoBadge } from "@/ui/demo-badge";
import { PortraitSlot } from "@/ui/portrait-slot";
import { AppPageHeader } from "@/ui/section";
import { StatusLabel } from "@/ui/status-label";
import { SubmitButton } from "@/ui/submit-button";
import { TabLinks } from "@/ui/tabs";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/applications", { locale: await getLocale() });
}

const TABS = {
  pending: ["pending"],
  approved: ["approved"],
  other: ["rejected", "suspended", "draft"],
  /** Not a profile status: the portraits waiting for review. */
  photos: [],
} as const;
type Tab = keyof typeof TABS;

export default async function AdminApplicationsPage({
  searchParams,
}: {
  searchParams: Promise<{ rodyti?: string }>;
}) {
  const [, { rodyti }, t, domain, common, locale] = await Promise.all([
    requireArea("admin"),
    searchParams,
    getTranslations("admin.applications"),
    getTranslations("domain"),
    getTranslations("common"),
    getLocale(),
  ]);
  const tab: Tab = rodyti && rodyti in TABS ? (rodyti as Tab) : "pending";
  const [applications, photos] = await Promise.all([
    tab === "photos" ? [] : listApplications([...TABS[tab]]),
    tab === "photos" ? listPendingPhotos() : [],
  ]);

  return (
    <>
      <AppPageHeader title={t("title")} />
      <TabLinks
        label={t("title")}
        current={tab}
        tabs={(Object.keys(TABS) as Tab[]).map((key) => ({
          key,
          label: t(`tabs.${key}`),
          href: {
            pathname: "/admin/applications",
            query: key === "pending" ? {} : { rodyti: key },
          },
        }))}
      />
      <div className="mt-6">
        {tab === "photos" ? (
          photos.length === 0 ? (
            <p className="text-ink-soft py-6">{t("photos.empty")}</p>
          ) : (
            <ul className="border-line max-w-[44rem] border-t">
              {photos.map((photo) => (
                <li
                  key={photo.id}
                  className="border-line flex flex-wrap items-center gap-x-6 gap-y-4 border-b py-5"
                >
                  <PortraitSlot
                    name={photo.tutorName}
                    label={photo.tutorName}
                    photo={{ id: photo.id, alt: t("photos.alt", { name: photo.tutorName }) }}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <Link
                      href={{
                        pathname: "/admin/applications/[id]",
                        params: { id: photo.tutorProfileId },
                      }}
                      className="link"
                    >
                      {photo.tutorName}
                    </Link>
                    <p className="text-ink-soft tabular mt-1 text-sm">
                      {formatDate(photo.createdAt, locale)}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-3">
                      {(["approve", "reject"] as const).map((decision) => (
                        <ActionForm key={decision} action={reviewTutorPhotoAction}>
                          <input type="hidden" name="photoId" value={photo.id} />
                          <input type="hidden" name="decision" value={decision} />
                          <SubmitButton
                            size="sm"
                            variant={decision === "approve" ? "primary" : "secondary"}
                            pendingLabel={common("actions.saving")}
                          >
                            {t(`photos.${decision}`)}
                          </SubmitButton>
                        </ActionForm>
                      ))}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )
        ) : applications.length === 0 ? (
          <p className="text-ink-soft py-6">{t("empty")}</p>
        ) : (
          <DataTable
            minWidth="32rem"
            columns={[
              { label: t("columns.name") },
              { label: t("columns.submitted") },
              { label: t("columns.status") },
            ]}
            rows={applications.map((application) => ({
              key: application.id,
              cells: [
                <span key="name" className="flex flex-wrap items-center gap-3">
                  <Link
                    href={{ pathname: "/admin/applications/[id]", params: { id: application.id } }}
                    className="link"
                  >
                    {application.name}
                  </Link>
                  {application.isDemo ? <DemoBadge label={domain("demoBadge")} /> : null}
                </span>,
                <span key="date" className="tabular whitespace-nowrap">
                  {application.submittedAt ? formatDate(application.submittedAt, locale) : ""}
                </span>,
                <StatusLabel
                  key="status"
                  tone={application.status === "pending" ? "attention" : "neutral"}
                >
                  {domain(`tutorStatus.${application.status}`)}
                </StatusLabel>,
              ],
            }))}
          />
        )}
      </div>
    </>
  );
}
