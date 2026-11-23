"use client";

import { useReportWebVitals } from "next/web-vitals";
import { useEffect } from "react";
import { usePathname, usePublicPathname } from "@/i18n/navigation";
import { setCurrentRoute, track, trackPageView } from "../client";
import { VITAL_METRICS, type VitalMetric } from "../events";

type Metric = Parameters<Parameters<typeof useReportWebVitals>[0]>[0];

// A stable reference: a new function would be called again with every metric so far.
function reportVital(metric: Metric): void {
  if (!(VITAL_METRICS as readonly string[]).includes(metric.name)) return;
  const precision = metric.name === "CLS" ? 1000 : 1;
  track("vital", {
    metric: metric.name as VitalMetric,
    value: Math.round(metric.value * precision) / precision,
    rating: metric.rating,
  });
}

function reportError(error: unknown): void {
  const name = error instanceof Error ? error.name : "UnknownError";
  track("error.client", {
    source: "window",
    errorName: /^[A-Za-z0-9_$.-]{1,64}$/.test(name) ? name : "UnknownError",
  });
}

let firstView = true;

/**
 * Counts page views, Web Vitals and uncaught errors on the public site. Rendered once by
 * PublicShell, so the signed-in areas, whose addresses contain record ids, are never counted.
 */
export function PageBeacon() {
  const route = usePathname();
  const path = usePublicPathname();
  useReportWebVitals(reportVital);

  useEffect(() => {
    setCurrentRoute(route);
    if (!firstView) return trackPageView({});
    firstView = false;
    const query = new URLSearchParams(window.location.search);
    trackPageView({
      referrer: document.referrer || undefined,
      utmSource: query.get("utm_source") ?? undefined,
      utmMedium: query.get("utm_medium") ?? undefined,
      utmCampaign: query.get("utm_campaign") ?? undefined,
    });
  }, [route, path]);

  useEffect(() => {
    const onError = (event: ErrorEvent) => reportError(event.error);
    const onRejection = (event: PromiseRejectionEvent) => reportError(event.reason);
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
