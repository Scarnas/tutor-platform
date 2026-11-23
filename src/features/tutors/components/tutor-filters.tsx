import { getLocale, getTranslations } from "next-intl/server";
import { subjectCatalog, TUTOR_LANGUAGES } from "@/content/subjects";
import { LEVEL_BANDS } from "@/domain/levels";
import { Link } from "@/i18n/navigation";
import { formatPriceCompact } from "@/lib/format";
import { Button } from "@/ui/button";
import { SelectField } from "@/ui/field";
import { hasActiveFilters, PRICE_FILTER_STEPS_EUR, type TutorFilters } from "../filters";

/**
 * A plain GET form: filters live in the URL, work without JavaScript and can be shared.
 * On a subject page the subject is fixed by the URL, so its select is left out.
 */
export async function TutorFiltersForm({
  filters,
  action,
  fixedSubject = false,
}: {
  filters: TutorFilters;
  action: string;
  fixedSubject?: boolean;
}) {
  const [t, domain, locale] = await Promise.all([
    getTranslations("public.tutors.filters"),
    getTranslations("domain"),
    getLocale(),
  ]);

  return (
    <form
      method="get"
      action={action}
      aria-label={t("title")}
      className="border-line grid grid-cols-1 gap-4 border-y py-6 sm:grid-cols-2 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end"
    >
      {fixedSubject ? null : (
        <SelectField name="subject" label={t("subject")} defaultValue={filters.subject ?? ""}>
          <option value="">{t("any")}</option>
          {subjectCatalog.map((subject) => (
            <option key={subject.slug} value={subject.slug}>
              {domain(`subjects.${subject.key}`)}
            </option>
          ))}
        </SelectField>
      )}
      <SelectField name="level" label={t("level")} defaultValue={filters.level ?? ""}>
        <option value="">{t("any")}</option>
        {Object.keys(LEVEL_BANDS).map((band) => (
          <option key={band} value={band}>
            {domain(`levelBands.${band}`)}
          </option>
        ))}
      </SelectField>
      <SelectField name="format" label={t("format")} defaultValue={filters.format ?? ""}>
        <option value="">{t("anyFormat")}</option>
        <option value="online">{domain("formats.online")}</option>
        <option value="in_person">{domain("formats.in_person")}</option>
      </SelectField>
      <SelectField name="maxPrice" label={t("maxPrice")} defaultValue={filters.maxPrice ?? ""}>
        <option value="">{t("anyFormat")}</option>
        {PRICE_FILTER_STEPS_EUR.map((euros) => (
          <option key={euros} value={euros}>
            {t("upTo", { price: formatPriceCompact(euros * 100, locale) })}
          </option>
        ))}
      </SelectField>
      <SelectField name="language" label={t("language")} defaultValue={filters.language ?? ""}>
        <option value="">{t("anyFormat")}</option>
        {TUTOR_LANGUAGES.map((language) => (
          <option key={language} value={language}>
            {domain(`languages.${language}`)}
          </option>
        ))}
      </SelectField>
      <div className="flex items-center gap-5">
        <Button type="submit" variant="secondary">
          {t("apply")}
        </Button>
        {hasActiveFilters(fixedSubject ? { ...filters, subject: undefined } : filters) ? (
          <Link href={action as "/tutors"} className="link flex min-h-11 items-center text-sm">
            {t("clear")}
          </Link>
        ) : null}
      </div>
    </form>
  );
}
