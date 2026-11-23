import { MAX_EVENTS_PER_BATCH, type SiteEvent, type SiteEventName, type TrackArgs } from "./events";

/**
 * The browser side of site events. Everything here lives in the page's memory: no cookie, no
 * localStorage, no fingerprint. The visit id is random and is gone when the page is reloaded.
 */
const ENDPOINT = "/api/events";
const FLUSH_AFTER_MS = 2000;

type Extras = Pick<
  Extract<SiteEvent, { name: "page.view" }>,
  "referrer" | "utmSource" | "utmMedium" | "utmCampaign"
>;

let visitId: string | undefined;
let currentRoute: string | undefined;
let queue: object[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

/** A visitor who has asked not to be tracked is not counted at all. */
function optedOut(): boolean {
  const privacy = navigator as Navigator & { globalPrivacyControl?: boolean };
  return privacy.globalPrivacyControl === true || navigator.doNotTrack === "1";
}

function flush(): void {
  clearTimeout(timer);
  timer = undefined;
  if (queue.length === 0) return;
  const events = queue;
  queue = [];
  visitId ??= crypto.randomUUID();
  try {
    navigator.sendBeacon(ENDPOINT, JSON.stringify({ visitId, events }));
  } catch {
    // Statistics are best effort: a failed send must never affect the page.
  }
}

/** The internal route id of the page being shown, attached to every event after it. */
export function setCurrentRoute(route: string): void {
  // An address no route matches comes back as typed; only a real route id is worth sending.
  currentRoute = /^\/[A-Za-z0-9[\]/._-]{0,99}$/.test(route) ? route : undefined;
}

export function track<Name extends SiteEventName>(...[name, props]: TrackArgs<Name>): void {
  enqueue(name, props, {});
}

export function trackPageView(extras: Extras): void {
  enqueue("page.view", undefined, extras);
}

function enqueue(name: SiteEventName, props: object | undefined, extras: Extras): void {
  if (typeof window === "undefined" || optedOut()) return;
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "hidden") flush();
    });
    window.addEventListener("pagehide", flush);
  }
  queue.push({ name, path: window.location.pathname, route: currentRoute, props, ...extras });
  if (queue.length >= MAX_EVENTS_PER_BATCH) flush();
  else timer ??= setTimeout(flush, FLUSH_AFTER_MS);
}
