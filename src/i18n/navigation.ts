/* eslint-disable no-restricted-imports -- the one module allowed to touch next/navigation */
import { redirect as nextRedirect } from "next/navigation";
import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

export const { Link, redirect, permanentRedirect, usePathname, useRouter, getPathname } =
  createNavigation(routing);

/**
 * The pathname as it is in the address bar. `usePathname` above returns the internal route id
 * instead, which stays the same when only a parameter changes.
 */
export { usePathname as usePublicPathname } from "next/navigation";

export type Href = Parameters<typeof getPathname>[0]["href"];

/** True for a same-site path such as "/paskyra", false for anything that could leave the site. */
export function isInternalPath(path: string): boolean {
  return /^\/(?![/\\])/.test(path) && !path.includes("://");
}

/**
 * Redirects to an already-localised path taken from user input (a `next` parameter).
 * Does nothing when the path is not internal, so it cannot be used as an open redirect.
 */
export function redirectToInternalPath(path: string): void {
  if (isInternalPath(path)) nextRedirect(path);
}

/**
 * Redirects to the payment provider's hosted checkout. The only redirect in the app that
 * leaves the site; anything that is not HTTPS is refused.
 */
export function redirectToCheckout(url: string): never {
  if (new URL(url).protocol !== "https:") throw new Error("Checkout URL must use HTTPS");
  nextRedirect(url);
}
