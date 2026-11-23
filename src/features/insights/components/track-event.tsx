"use client";

import { useEffect } from "react";
import { track } from "../client";
import type { SiteEvent, SiteEventName } from "../events";

type Trackable = {
  [Name in SiteEventName]: { name: Name; props?: Extract<SiteEvent, { name: Name }>["props"] };
}[SiteEventName];

/**
 * Lets a server-rendered page report one event when it is shown. Give it a `key` made from
 * the props when the same page can be shown again with different ones.
 */
export function TrackEvent(event: Trackable) {
  const { name, props } = event;
  const serialized = JSON.stringify(props ?? {});
  useEffect(() => {
    (track as (name: SiteEventName, props: object) => void)(name, JSON.parse(serialized) as object);
  }, [name, serialized]);
  return null;
}
