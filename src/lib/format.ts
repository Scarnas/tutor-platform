import { policy } from "@/config/policy";

const INTL_LOCALES: Record<string, string> = { lt: "lt-LT", en: "en-GB" };
const intlLocale = (locale: string): string => INTL_LOCALES[locale] ?? "lt-LT";

const formatters = new Map<string, Intl.DateTimeFormat>();

function dateFormatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}:${JSON.stringify(options)}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(intlLocale(locale), {
      timeZone: policy.timeZone,
      ...options,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** 24,00 € */
export function formatPrice(cents: number, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: policy.currency,
  }).format(cents / 100);
}

/** 24 € for whole euros, 24,50 € otherwise. For rates and ranges, where ",00" is noise. */
export function formatPriceCompact(cents: number, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), {
    style: "currency",
    currency: policy.currency,
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}

/** 20-35 € */
export function formatPriceRange(minCents: number, maxCents: number, locale: string): string {
  if (minCents === maxCents) return formatPriceCompact(minCents, locale);
  const from = formatPriceCompact(minCents, locale).replace(/\s*€$/, "");
  return `${from}-${formatPriceCompact(maxCents, locale)}`;
}

/** 2026 m. spalio 12 d. */
export function formatDate(date: Date, locale: string): string {
  return dateFormatter(locale, { dateStyle: "long" }).format(date);
}

/** spalio 12 d. */
export function formatDayMonth(date: Date, locale: string): string {
  return dateFormatter(locale, { month: "long", day: "numeric" }).format(date);
}

/** 2026 m. spalio 12 d., pirmadienis */
export function formatDateWithWeekday(date: Date, locale: string): string {
  return dateFormatter(locale, { dateStyle: "full" }).format(date);
}

/** 16:30 */
export function formatTime(date: Date, locale: string): string {
  return dateFormatter(locale, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(
    date,
  );
}

/** 16:30-17:30 */
export function formatTimeRange(start: Date, end: Date, locale: string): string {
  return `${formatTime(start, locale)}-${formatTime(end, locale)}`;
}

/** 2026 m. spalio 12 d., 16:30 */
export function formatDateTime(date: Date, locale: string): string {
  return `${formatDate(date, locale)}, ${formatTime(date, locale)}`;
}

/** 2026 m. spalis */
export function formatMonth(date: Date, locale: string): string {
  return dateFormatter(locale, { year: "numeric", month: "long" }).format(date);
}

/** 08:30 from a minute of the day. */
export function formatMinuteOfDay(minute: number): string {
  const hours = String(Math.floor(minute / 60)).padStart(2, "0");
  const minutes = String(minute % 60).padStart(2, "0");
  return `${hours}:${minutes}`;
}
