import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { getPageMeta } from "@/content/meta";
import {
  addExceptionAction,
  removeExceptionAction,
  saveRulesAction,
} from "@/features/teach/actions";
import { requireTutorPage } from "@/features/teach/require-tutor";
import { listRules, listUpcomingExceptions } from "@/features/teach/service";
import { policy } from "@/config/policy";
import { RULE_WEEKS } from "@/domain/availability";
import { addDays, isoDateInZone, isoWeekday, weekParity, zonedTimeToInstant } from "@/domain/time";
import { formatDate, formatDayMonth, formatMinuteOfDay } from "@/lib/format";
import { ActionForm } from "@/ui/action-form";
import { FormSelectField, FormTextField } from "@/ui/form-fields";
import { AppPageHeader, Section } from "@/ui/section";
import { SubmitButton } from "@/ui/submit-button";

export async function generateMetadata(): Promise<Metadata> {
  return getPageMeta("/teach/availability", { locale: await getLocale() });
}

const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;
const ROWS_PER_DAY = 3;
const timeInput =
  "tabular min-h-11 w-full rounded-sm border border-line-strong bg-surface px-2 text-base hover:border-ink";

/** This week and next, from Monday to Sunday, with whether each is even or odd. */
function currentWeeks(now: Date, locale: string) {
  const today = isoDateInZone(now, policy.timeZone);
  const monday = addDays(today, 1 - isoWeekday(today));
  return [0, 7].map((offset) => {
    const start = addDays(monday, offset);
    const day = (date: string) =>
      formatDayMonth(zonedTimeToInstant(date, 720, policy.timeZone), locale);
    return { from: day(start), to: day(addDays(start, 6)), parity: weekParity(start) };
  });
}

/** 1440 is shown as 00:00, the way a time input writes midnight. */
const timeValue = (minute: number | undefined): string =>
  minute === undefined ? "" : formatMinuteOfDay(minute % 1440);

export default async function AvailabilityPage() {
  const [user, t, domain, common, locale] = await Promise.all([
    requireTutorPage(),
    getTranslations("teach.availability"),
    getTranslations("domain"),
    getTranslations("common.actions"),
    getLocale(),
  ]);
  const [thisWeek, nextWeek] = currentWeeks(new Date(), locale);
  const [rules, exceptions] = await Promise.all([
    listRules(user.tutorProfileId),
    listUpcomingExceptions(user.tutorProfileId, new Date()),
  ]);

  return (
    <>
      <AppPageHeader title={t("title")} lead={t("lead")} />

      <Section title={t("weeklyTitle")}>
        <p className="text-ink-soft mb-4">{t("weeklyHint", { count: ROWS_PER_DAY })}</p>
        {thisWeek && nextWeek ? (
          <div className="bg-sun-soft mb-6 max-w-[40rem] rounded-lg p-4">
            <p className="font-medium">
              {t("parity.thisWeek", { ...thisWeek, parity: t(`parity.${thisWeek.parity}`) })}
            </p>
            <p className="text-ink-soft mt-1">
              {t("parity.nextWeek", { ...nextWeek, parity: t(`parity.${nextWeek.parity}`) })}
            </p>
            <p className="text-ink-soft mt-2 text-sm">{t("parity.hint")}</p>
          </div>
        ) : null}
        <ActionForm action={saveRulesAction} className="max-w-[40rem]">
          <div className="border-line border-t">
            {WEEKDAYS.map((weekday) => {
              const dayRules = rules.filter((rule) => rule.weekday === weekday);
              const name = domain(`weekdays.${weekday}`);
              return (
                <div
                  key={weekday}
                  role="group"
                  aria-labelledby={`weekday-${weekday}`}
                  className="border-line grid grid-cols-1 gap-x-6 gap-y-2 border-b py-4 sm:grid-cols-[10rem_1fr]"
                >
                  <p id={`weekday-${weekday}`} className="font-medium sm:pt-2.5">
                    {name}
                  </p>
                  <div className="flex flex-col gap-2">
                    {Array.from({ length: Math.max(ROWS_PER_DAY, dayRules.length) }, (_, row) => (
                      <div
                        key={row}
                        className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:grid-cols-[1fr_auto_1fr_11rem]"
                      >
                        <input type="hidden" name="weekday[]" value={weekday} />
                        <input
                          type="time"
                          name="start[]"
                          step={1800}
                          aria-label={t("from", { weekday: name, index: row + 1 })}
                          defaultValue={timeValue(dayRules[row]?.startMinute)}
                          className={timeInput}
                        />
                        <span aria-hidden className="text-ink-soft">
                          {t("columnTo").toLocaleLowerCase(locale)}
                        </span>
                        <input
                          type="time"
                          name="end[]"
                          step={1800}
                          aria-label={t("to", { weekday: name, index: row + 1 })}
                          defaultValue={timeValue(dayRules[row]?.endMinute)}
                          className={timeInput}
                        />
                        <select
                          name="weeks[]"
                          defaultValue={dayRules[row]?.weeks ?? "every"}
                          aria-label={t("weeks", { weekday: name, index: row + 1 })}
                          className={`${timeInput} col-span-3 sm:col-span-1`}
                        >
                          {RULE_WEEKS.map((weeks) => (
                            <option key={weeks} value={weeks}>
                              {t(`weekOptions.${weeks}`)}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
          <SubmitButton pendingLabel={common("saving")} className="mt-6">
            {t("save")}
          </SubmitButton>
        </ActionForm>
      </Section>

      <Section title={t("exceptionsTitle")}>
        <p className="text-ink-soft mb-4">{t("exceptionsLead")}</p>
        {exceptions.length === 0 ? (
          <p className="text-ink-soft">{t("exceptionsEmpty")}</p>
        ) : (
          <ul className="border-line max-w-[40rem] border-t">
            {exceptions.map((exception) => {
              const date = formatDate(new Date(`${exception.date}T12:00:00Z`), locale);
              return (
                <li
                  key={exception.id}
                  className="border-line flex flex-wrap items-center justify-between gap-4 border-b py-3"
                >
                  <p className="tabular">
                    <span className="font-medium">{date}</span>
                    {", "}
                    {t(`kinds.${exception.kind}`).toLocaleLowerCase(locale)}{" "}
                    {exception.startMinute === null || exception.endMinute === null
                      ? t("wholeDay")
                      : `${formatMinuteOfDay(exception.startMinute)}-${formatMinuteOfDay(exception.endMinute % 1440)}`}
                  </p>
                  <ActionForm action={removeExceptionAction}>
                    <input type="hidden" name="exceptionId" value={exception.id} />
                    <SubmitButton
                      variant="quiet"
                      size="sm"
                      pendingLabel={common("saving")}
                      aria-label={t("removeLabel", { date })}
                    >
                      {t("remove")}
                    </SubmitButton>
                  </ActionForm>
                </li>
              );
            })}
          </ul>
        )}

        <h3 className="mt-10 font-sans text-lg font-semibold tracking-normal">{t("addTitle")}</h3>
        <ActionForm action={addExceptionAction} className="mt-4 flex max-w-[40rem] flex-col gap-5">
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
            <FormTextField name="date" type="date" label={t("date")} required />
            <FormSelectField name="kind" label={t("kind")} defaultValue="unavailable">
              <option value="unavailable">{t("kinds.unavailable")}</option>
              <option value="extra">{t("kinds.extra")}</option>
            </FormSelectField>
            <FormTextField name="start" type="time" step={1800} label={t("start")} />
            <FormTextField name="end" type="time" step={1800} label={t("end")} />
          </div>
          <p className="text-ink-soft text-sm">{t("timeHint")}</p>
          <SubmitButton variant="secondary" pendingLabel={common("saving")} className="self-start">
            {t("add")}
          </SubmitButton>
        </ActionForm>
      </Section>
    </>
  );
}
