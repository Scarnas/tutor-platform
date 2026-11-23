import { getTranslations } from "next-intl/server";
import { weeklyCoverage } from "@/domain/timetable";
import { listPublicTeachingRules } from "@/features/tutors/queries";
import { cn } from "@/lib/cn";

const FIRST_HOUR = 8;
const LAST_HOUR = 20;
const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

/** Deeper blue for more tutors. The count is also in each cell as text for screen readers. */
const shade = (count: number): string =>
  count >= 3 ? "bg-accent" : count === 2 ? "bg-accent/60" : count === 1 ? "bg-accent/25" : "";

/**
 * The home page's signature element: a school timetable of the hours tutors currently teach,
 * computed from their weekly schedules. Real data, so it changes as tutors do.
 */
export async function TeachingTimetable() {
  const [t, domain, rules] = await Promise.all([
    getTranslations("public.home.timetable"),
    getTranslations("domain"),
    listPublicTeachingRules(),
  ]);
  const grid = weeklyCoverage(rules, FIRST_HOUR, LAST_HOUR);
  const hasHours = grid.some((row) => row.some((count) => count > 0));

  return (
    <figure className="border-line bg-surface shadow-card rounded-lg border p-4 sm:p-6">
      <table className="w-full table-fixed border-collapse">
        <caption className="mb-4 text-left">
          <span className="text-ink block text-xl font-bold tracking-tight">{t("title")}</span>
          <span className="text-ink-soft mt-1 block text-sm">
            {t(hasHours ? "caption" : "empty")}
          </span>
        </caption>
        <thead>
          <tr>
            <td className="w-10" />
            {WEEKDAYS.map((weekday) => (
              <th
                key={weekday}
                scope="col"
                className="text-ink pb-2 text-center text-sm font-semibold"
              >
                <abbr title={domain(`weekdays.${weekday}`)} className="no-underline">
                  {domain(`weekdaysShort.${weekday}`)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {grid.map((row, index) => {
            const hour = FIRST_HOUR + index;
            return (
              <tr key={hour}>
                <th
                  scope="row"
                  className="tabular text-ink-soft pr-2 text-right text-xs font-normal"
                >
                  <span aria-hidden>{hour}</span>
                  <span className="sr-only">{t("hour", { hour })}</span>
                </th>
                {row.map((count, weekdayIndex) => (
                  <td key={weekdayIndex} className="border-grid h-5 border p-0 sm:h-6">
                    <span className={cn("block h-full w-full", shade(count))}>
                      <span className="sr-only">{t("count", { count })}</span>
                    </span>
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
      {hasHours ? (
        <figcaption className="text-ink-soft mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
          <span>{t("legend")}:</span>
          {(
            [
              ["legendOne", 1],
              ["legendTwo", 2],
              ["legendMore", 3],
            ] as const
          ).map(([label, count]) => (
            <span key={label} className="tabular inline-flex items-center gap-2">
              <span aria-hidden className={cn("border-grid size-4 border", shade(count))} />
              {t(label)}
            </span>
          ))}
          <span className="basis-full">{t("note")}</span>
        </figcaption>
      ) : null}
    </figure>
  );
}
