import { getTranslations } from "next-intl/server";
import { TrackEvent } from "@/features/insights/components/track-event";
import { PublicShell } from "@/features/shell/public-shell";
import { ButtonLink } from "@/ui/button";
import { PageHeader } from "@/ui/page";

export default async function NotFound() {
  const t = await getTranslations("errors.page");
  return (
    <PublicShell>
      <TrackEvent name="page.not_found" />
      <div className="container-page pb-24">
        <PageHeader title={t("notFoundTitle")} lead={t("notFoundBody")}>
          <ButtonLink href="/" variant="secondary">
            {t("home")}
          </ButtonLink>
        </PageHeader>
      </div>
    </PublicShell>
  );
}
