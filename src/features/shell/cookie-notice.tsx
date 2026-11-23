import { cookies } from "next/headers";
import { getTranslations } from "next-intl/server";
import { CONSENT_COOKIE, optionalCookieCategories } from "@/config/cookies";
import { Link } from "@/i18n/navigation";
import { Button } from "@/ui/button";
import { saveCookieChoice } from "./cookie-actions";

/**
 * Shown until a choice is made. With optional categories configured it offers "accept" and
 * "necessary only" as two equally prominent buttons, so refusing is as easy as agreeing and
 * nothing optional runs before an explicit opt-in.
 */
export async function CookieNotice() {
  if ((await cookies()).has(CONSENT_COOKIE)) return null;
  const t = await getTranslations("common.cookies");
  const hasOptional = optionalCookieCategories.length > 0;

  return (
    <section
      aria-labelledby="cookie-notice-title"
      data-print-hidden
      className="border-line-strong bg-surface fixed inset-x-0 bottom-0 z-20 border-t"
    >
      <form
        action={saveCookieChoice}
        className="container-page flex flex-col gap-4 py-4 md:flex-row md:items-center md:justify-between"
      >
        <div className="max-w-measure text-sm">
          <h2 id="cookie-notice-title" className="font-sans text-sm font-semibold tracking-normal">
            {t("title")}
          </h2>
          <p className="text-ink-soft mt-1">
            {t("body")}{" "}
            <Link href="/legal/cookies" className="link">
              {t("policyLink")}
            </Link>
          </p>
        </div>
        {hasOptional ? (
          <div className="flex flex-wrap gap-3 self-start md:self-auto">
            <Button type="submit" name="choice" value="all" variant="secondary" size="sm">
              {t("acceptAll")}
            </Button>
            <Button type="submit" name="choice" value="necessary" variant="secondary" size="sm">
              {t("rejectOptional")}
            </Button>
          </div>
        ) : (
          <Button type="submit" variant="secondary" size="sm" className="self-start md:self-auto">
            {t("acknowledge")}
          </Button>
        )}
      </form>
    </section>
  );
}
