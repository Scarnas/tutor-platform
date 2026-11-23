"use client";

import { useEffect } from "react";
import { usePathname } from "@/i18n/navigation";

type Fbq = ((...args: unknown[]) => void) & {
  callMethod?: (...args: unknown[]) => void;
  queue: unknown[][];
  push: Fbq;
  loaded: boolean;
  version: string;
};

declare global {
  interface Window {
    fbq?: Fbq;
    _fbq?: Fbq;
  }
}

let initialisedFor: string | undefined;

/** The standard Meta bootstrap, written out so no inline script (and no CSP exception) is needed. */
function loadPixel(pixelId: string): void {
  if (!window.fbq) {
    const fbq = function (...args: unknown[]) {
      if (fbq.callMethod) fbq.callMethod(...args);
      else fbq.queue.push(args);
    } as Fbq;
    fbq.push = fbq;
    fbq.loaded = true;
    fbq.version = "2.0";
    fbq.queue = [];
    window.fbq = fbq;
    window._fbq ??= fbq;
    const script = document.createElement("script");
    script.async = true;
    script.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(script);
  }
  window.fbq("consent", "grant");
  if (initialisedFor !== pixelId) {
    window.fbq("init", pixelId);
    initialisedFor = pixelId;
  }
}

/**
 * Meta Pixel for ad measurement. Rendered by PublicShell with `enabled` only when the visitor
 * has accepted marketing cookies; until then nothing is loaded and nothing is sent to Meta.
 * Counts a PageView on the first page and on every client-side navigation after it.
 */
export function MetaPixel({ pixelId, enabled }: { pixelId: string; enabled: boolean }) {
  const route = usePathname();

  useEffect(() => {
    if (!enabled) {
      window.fbq?.("consent", "revoke");
      return;
    }
    loadPixel(pixelId);
    window.fbq?.("track", "PageView");
  }, [enabled, pixelId, route]);

  return null;
}
