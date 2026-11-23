"use server";

import { cookies } from "next/headers";
import {
  CONSENT_COOKIE,
  CONSENT_MAX_AGE_SECONDS,
  META_PIXEL_COOKIES,
  optionalCookieCategories,
} from "@/config/cookies";
import { env, useSecureCookies } from "@/config/env";

/**
 * Stores which optional categories were accepted. "all" and "necessary" come from the two
 * buttons of the notice; otherwise only ticked keys that exist in config are kept.
 */
export async function saveCookieChoice(formData: FormData): Promise<void> {
  const choice = formData.get("choice");
  const keys = optionalCookieCategories.map((category) => category.key);
  const accepted =
    choice === "all"
      ? keys
      : choice === "necessary"
        ? []
        : keys.filter((key) => formData.get(`category:${key}`) === "on");

  (await cookies()).set(CONSENT_COOKIE, JSON.stringify({ accepted }), {
    httpOnly: true,
    secure: useSecureCookies,
    sameSite: "lax",
    path: "/",
    maxAge: CONSENT_MAX_AGE_SECONDS,
  });
}

/** Forgets the choice, so the notice is shown again, and removes the Meta Pixel's cookies. */
export async function resetCookieChoice(): Promise<void> {
  const jar = await cookies();
  jar.delete(CONSENT_COOKIE);
  const hostname = new URL(env.APP_URL).hostname;
  for (const name of META_PIXEL_COOKIES) {
    jar.delete({ name, path: "/" });
    // The pixel sets its cookies on the registrable domain, e.g. ".tutorbase.example".
    jar.delete({ name, path: "/", domain: `.${hostname.replace(/^www\./, "")}` });
  }
}
