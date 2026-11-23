import {
  eventBatchSchema,
  siteEventSchema,
  type ServerEventName,
  type SiteEventName,
} from "./events";

/**
 * Reduces what a browser sends to the coarse facts that are stored. Pure functions, so the
 * rules about what is kept can be read and tested in one place.
 */
export type Device = "mobile" | "tablet" | "desktop";

const BOT =
  /bot|crawl|spider|slurp|headless|lighthouse|pingdom|uptime|monitor|preview|curl|wget|python-requests|axios|node-fetch|go-http-client/i;

/** Automated clients are not counted. An absent User-Agent is treated as one. */
export function isBot(userAgent: string | null): boolean {
  return !userAgent || BOT.test(userAgent);
}

/** The device class is all that is kept of a User-Agent. */
export function classifyDevice(userAgent: string): Device {
  if (/ipad|tablet|kindle|silk|playbook/i.test(userAgent)) return "tablet";
  if (/android/i.test(userAgent)) return /mobile/i.test(userAgent) ? "mobile" : "tablet";
  if (/iphone|ipod|mobile|windows phone/i.test(userAgent)) return "mobile";
  return "desktop";
}

/**
 * The host a visitor came from, without path or query. Null for our own pages, for anything
 * that is not a web address, and for a missing referrer.
 */
export function referrerHost(referrer: string | undefined, appUrl: string): string | null {
  if (!referrer) return null;
  try {
    const url = new URL(referrer);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    if (url.host === new URL(appUrl).host) return null;
    return url.hostname.replace(/^www\./, "").slice(0, 100);
  } catch {
    return null;
  }
}

/** A campaign tag is kept only when it looks like one: a short code, not a sentence. */
export function sanitizeTag(value: string | undefined): string | null {
  const tag = value?.trim().toLowerCase();
  return tag && /^[\w.-]{1,64}$/.test(tag) ? tag : null;
}

const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

/** Record ids never belong in a path: an error or a 404 can be reported from any page. */
export function scrubPath(path: string): string {
  return path.replace(UUID, "[id]");
}

type Props = Record<string, string | number | boolean | null>;

/** One row of `site_events`, before the database adds its id and timestamp. */
export type SiteEventRow = {
  name: SiteEventName | ServerEventName;
  visitId?: string | null;
  path?: string | null;
  route?: string | null;
  referrerHost?: string | null;
  utmSource?: string | null;
  utmMedium?: string | null;
  utmCampaign?: string | null;
  device?: Device | null;
  props?: Props | null;
};

/**
 * Turns a posted batch into rows. Events that do not match the schema are dropped one by one;
 * a batch from an automated client, or one that is not a batch at all, yields nothing.
 */
export function batchToRows(
  body: unknown,
  context: { userAgent: string | null; appUrl: string },
): SiteEventRow[] {
  if (isBot(context.userAgent)) return [];
  const batch = eventBatchSchema.safeParse(body);
  if (!batch.success) return [];
  const device = classifyDevice(context.userAgent ?? "");

  const rows: SiteEventRow[] = [];
  for (const candidate of batch.data.events) {
    const parsed = siteEventSchema.safeParse(candidate);
    if (!parsed.success) continue;
    const event = parsed.data;
    const props = event.props && Object.keys(event.props).length > 0 ? event.props : null;
    rows.push({
      name: event.name,
      visitId: batch.data.visitId,
      path: scrubPath(event.path),
      route: event.route ?? null,
      device,
      props,
      ...(event.name === "page.view"
        ? {
            referrerHost: referrerHost(event.referrer, context.appUrl),
            utmSource: sanitizeTag(event.utmSource),
            utmMedium: sanitizeTag(event.utmMedium),
            utmCampaign: sanitizeTag(event.utmCampaign),
          }
        : {}),
    });
  }
  return rows;
}
