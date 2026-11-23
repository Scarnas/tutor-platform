import { defineRouting } from "next-intl/routing";
import { defaultLocale, locales, pathnames } from "@/content/routes";

export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: "as-needed",
  localeDetection: false,
  pathnames,
});
