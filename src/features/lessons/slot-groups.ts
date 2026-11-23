import { addDays, isoDateInZone, isoWeekday } from "@/domain/time";
import { policy } from "@/config/policy";
import { formatDate, formatTime } from "@/lib/format";

export type SlotDay = { date: string; label: string; slots: { value: string; label: string }[] };
export type SlotWeek = { label: string; days: SlotDay[] };

/**
 * Groups bookable start times into Monday-to-Sunday weeks of Vilnius calendar days, with all
 * labels formatted on the server. Days without free time are kept so each week reads as a
 * full week; weeks without any free time are dropped.
 */
export function groupSlotsByWeek(
  slots: readonly Date[],
  locale: string,
  weekdayLabel: (isoWeekdayNumber: number) => string,
): SlotWeek[] {
  const byDate = new Map<string, Date[]>();
  for (const slot of slots) {
    const date = isoDateInZone(slot, policy.timeZone);
    byDate.set(date, [...(byDate.get(date) ?? []), slot]);
  }
  const dates = [...byDate.keys()].toSorted();
  const first = dates.at(0);
  const last = dates.at(-1);
  if (!first || !last) return [];

  const weeks: SlotWeek[] = [];
  for (
    let monday = addDays(first, 1 - isoWeekday(first));
    monday <= last;
    monday = addDays(monday, 7)
  ) {
    const days: SlotDay[] = Array.from({ length: 7 }, (_, offset) => {
      const date = addDays(monday, offset);
      const daySlots = byDate.get(date) ?? [];
      const noon = new Date(`${date}T12:00:00Z`);
      return {
        date,
        label: `${weekdayLabel(offset + 1)}, ${formatDate(noon, locale)}`,
        slots: daySlots.map((slot) => ({
          value: slot.toISOString(),
          label: formatTime(slot, locale),
        })),
      };
    });
    if (days.some((day) => day.slots.length > 0)) {
      weeks.push({ label: formatDate(new Date(`${monday}T12:00:00Z`), locale), days });
    }
  }
  return weeks;
}
