export type CalendarEvent = {
  uid: string;
  start: Date;
  end: Date;
  summary: string;
  description?: string;
  location?: string;
  url?: string;
  /** When the event was created or last changed. */
  stamp: Date;
  /** Increase on every reschedule so calendar apps replace the earlier entry. */
  sequence?: number;
};

const utcStamp = (date: Date): string =>
  date
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");

const escapeText = (value: string): string =>
  value.replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** RFC 5545 limits lines to 75 octets; longer ones continue on a line starting with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let bytes = 0;
  for (const character of line) {
    const size = encoder.encode(character).length;
    const limit = parts.length === 0 ? 75 : 74;
    if (bytes + size > limit) {
      parts.push(current);
      current = "";
      bytes = 0;
    }
    current += character;
    bytes += size;
  }
  parts.push(current);
  return parts.join("\r\n ");
}

const eventLines = (event: CalendarEvent): (string | null)[] => [
  "BEGIN:VEVENT",
  `UID:${event.uid}`,
  `DTSTAMP:${utcStamp(event.stamp)}`,
  `DTSTART:${utcStamp(event.start)}`,
  `DTEND:${utcStamp(event.end)}`,
  `SEQUENCE:${event.sequence ?? 0}`,
  `SUMMARY:${escapeText(event.summary)}`,
  event.description ? `DESCRIPTION:${escapeText(event.description)}` : null,
  event.location ? `LOCATION:${escapeText(event.location)}` : null,
  event.url ? `URL:${event.url}` : null,
  "STATUS:CONFIRMED",
  "END:VEVENT",
];

/** An iCalendar file in UTC, which every calendar app converts to local time. */
export function buildIcs(event: CalendarEvent | readonly CalendarEvent[]): string {
  const events = Array.isArray(event)
    ? (event as readonly CalendarEvent[])
    : [event as CalendarEvent];
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//TutorBase//Lessons//LT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flatMap(eventLines),
    "END:VCALENDAR",
  ];
  return `${lines
    .filter((line): line is string => line !== null)
    .map(fold)
    .join("\r\n")}\r\n`;
}
