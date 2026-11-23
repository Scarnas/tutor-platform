import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import { moderateReviewAction } from "@/features/admin/actions";
import { listReviewsForModeration } from "@/features/reviews/service";
import { formatDate } from "@/lib/format";
import { requireArea } from "@/server/authz/guard";
import { ActionForm } from "@/ui/action-form";
import { FormTextField } from "@/ui/form-fields";
import { AppPageHeader } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";
import { TabLinks } from "@/ui/tabs";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/admin/reviews", { locale: await getLocale() });
}

const TABS = ["pending", "published", "rejected"] as const;
type Tab = (typeof TABS)[number];

export default async function AdminReviewsPage({
  searchParams,
}: {
  searchParams: Promise<{ rodyti?: string }>;
}) {
  const [, { rodyti }, t, common, locale] = await Promise.all([
    requireArea("admin"),
    searchParams,
    getTranslations("admin.reviews"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  const tab: Tab = TABS.find((candidate) => candidate === rodyti) ?? "pending";
  const reviews = await listReviewsForModeration(tab);

  return (
    <>
      <AppPageHeader title={t("title")} />
      <TabLinks
        label={t("title")}
        current={tab}
        tabs={TABS.map((key) => ({
          key,
          label: t(`tabs.${key}`),
          href: { pathname: "/admin/reviews", query: key === "pending" ? {} : { rodyti: key } },
        }))}
      />
      {reviews.length === 0 ? (
        <p className="text-ink-soft py-10">{t("empty")}</p>
      ) : (
        <ul className="max-w-[48rem]">
          {reviews.map((review) => (
            <li key={review.id} className="border-line border-b py-6">
              <p className="tabular text-ink-soft text-sm">
                {t("about", { tutor: review.tutorName })}. {formatDate(review.createdAt, locale)}.{" "}
                {t("rating", { rating: review.rating })}
              </p>
              <p className="mt-3 whitespace-pre-line">{review.body}</p>
              {review.rejectionReason ? (
                <p className="text-ink-soft mt-2 text-sm">
                  {t("rejectionReason", { reason: review.rejectionReason })}
                </p>
              ) : null}
              {tab === "pending" ? (
                <div className="mt-5 flex flex-wrap items-start gap-x-8 gap-y-4">
                  <ActionForm action={moderateReviewAction}>
                    <input type="hidden" name="reviewId" value={review.id} />
                    <input type="hidden" name="decision" value="published" />
                    <SubmitButton size="sm" pendingLabel={common("saving")}>
                      {t("publish")}
                    </SubmitButton>
                  </ActionForm>
                  <details>
                    <summary className="link flex min-h-11 cursor-pointer items-center text-sm">
                      {t("rejectTitle")}
                    </summary>
                    <ActionForm
                      action={moderateReviewAction}
                      className="flex w-72 flex-col gap-4 py-3"
                    >
                      <input type="hidden" name="reviewId" value={review.id} />
                      <input type="hidden" name="decision" value="rejected" />
                      <FormTextField
                        id={`reason-${review.id}`}
                        name="reason"
                        label={t("reason")}
                        required
                      />
                      <SubmitButton variant="danger" size="sm" pendingLabel={common("saving")}>
                        {t("reject")}
                      </SubmitButton>
                    </ActionForm>
                  </details>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
