import { getTranslations } from "next-intl/server";
import type { ComponentProps } from "react";
import { Link } from "@/i18n/navigation";
import { buttonStyles } from "./button";

type LinkHref = ComponentProps<typeof Link>["href"];

/** Previous and next links with a text status. Renders nothing for a single page. */
export async function Pagination({
  page,
  pageCount,
  hrefFor,
}: {
  page: number;
  pageCount: number;
  hrefFor: (page: number) => LinkHref;
}) {
  if (pageCount <= 1) return null;
  const t = await getTranslations("common.pagination");
  const linkClass = buttonStyles({ variant: "secondary", size: "sm" });

  return (
    <nav aria-label={t("label")} className="mt-10 flex items-center justify-between gap-4">
      {page > 1 ? (
        <Link href={hrefFor(page - 1)} rel="prev" className={linkClass}>
          {t("previous")}
        </Link>
      ) : (
        <span />
      )}
      <p className="tabular text-ink-soft text-sm">{t("status", { page, total: pageCount })}</p>
      {page < pageCount ? (
        <Link href={hrefFor(page + 1)} rel="next" className={linkClass}>
          {t("next")}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
