import { getLocale, getTranslations } from "next-intl/server";
import { policy } from "@/config/policy";
import { db } from "@/server/db/client";
import { listBookableSlots } from "../availability";
import { groupSlotsByWeek } from "../slot-groups";
import { SlotPicker } from "./slot-picker";

/** Loads a tutor's free time for a lesson length and renders the picker or an empty state. */
export async function SlotSection({
  tutorProfileId,
  durationMinutes,
  ignoreLessonId,
}: {
  tutorProfileId: string;
  durationMinutes: number;
  ignoreLessonId?: string;
}) {
  const [t, domain, locale] = await Promise.all([
    getTranslations("booking.slots"),
    getTranslations("domain"),
    getLocale(),
  ]);
  const slots = await listBookableSlots(db, tutorProfileId, durationMinutes, new Date(), {
    ignoreLessonId,
  });
  const weeks = groupSlotsByWeek(slots, locale, (weekday) => domain(`weekdays.${weekday}`));

  if (weeks.length === 0) {
    return (
      <div className="border-line-strong bg-surface border-l-2 p-4">
        <p className="font-medium">{t("emptyTitle")}</p>
        <p className="text-ink-soft mt-1">
          {t("emptyBody", { days: policy.booking.maxAdvanceDays })}
        </p>
      </div>
    );
  }
  return (
    <>
      <p className="text-ink-soft mb-4 text-sm">{t("timezone")}</p>
      <SlotPicker
        weeks={weeks}
        durationMinutes={durationMinutes}
        labels={{
          previousWeek: t("previousWeek"),
          nextWeek: t("nextWeek"),
          weekOf: weeks.map((week) => t("weekOf", { date: week.label })),
          noneOnDay: t("noneOnDay"),
        }}
      />
    </>
  );
}
