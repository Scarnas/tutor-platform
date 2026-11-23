/**
 * The single routing config. Keys are internal route ids (they match the folders under
 * src/app/[locale]); values are the public URL per locale. Changing a public slug means editing
 * it here and adding the old path to `redirects`.
 */
export const locales = ["lt"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "lt";

export const pathnames = {
  "/": "/",
  "/how-it-works": { lt: "/kaip-tai-veikia" },
  "/subjects": { lt: "/dalykai" },
  "/tutors": { lt: "/korepetitoriai" },
  "/tutors/[subject]": { lt: "/korepetitoriai/[subject]" },
  "/tutor/[slug]": { lt: "/korepetitorius/[slug]" },
  "/pricing": { lt: "/kainos" },
  "/faq": { lt: "/duk" },
  "/become-a-tutor": { lt: "/tapk-korepetitoriumi" },
  "/contact": { lt: "/kontaktai" },
  "/request": { lt: "/uzklausa" },
  "/request/sent": { lt: "/uzklausa/issiusta" },
  "/legal/privacy": { lt: "/privatumo-politika" },
  "/legal/terms": { lt: "/taisykles" },
  "/legal/cookies": { lt: "/slapuku-politika" },

  "/login": { lt: "/prisijungti" },
  "/register": { lt: "/registracija" },
  "/forgot-password": { lt: "/pamirsau-slaptazodi" },
  "/reset-password": { lt: "/naujas-slaptazodis" },
  "/verify-email": { lt: "/patvirtinti-el-pasta" },
  "/accept-invite": { lt: "/priimti-kvietima" },

  "/account": { lt: "/paskyra" },
  "/account/lessons": { lt: "/paskyra/pamokos" },
  "/account/lessons/[id]": { lt: "/paskyra/pamokos/[id]" },
  "/account/students": { lt: "/paskyra/mokiniai" },
  "/account/balance": { lt: "/paskyra/balansas" },
  "/account/invoices": { lt: "/paskyra/saskaitos" },
  "/account/invoices/[id]": { lt: "/paskyra/saskaitos/[id]" },
  "/account/settings": { lt: "/paskyra/nustatymai" },
  "/book/[slug]": { lt: "/rezervuoti/[slug]" },
  "/payment/return": { lt: "/mokejimas/grizimas" },

  "/teach": { lt: "/korepetitoriui" },
  "/teach/availability": { lt: "/korepetitoriui/grafikas" },
  "/teach/lessons": { lt: "/korepetitoriui/pamokos" },
  "/teach/lessons/[id]": { lt: "/korepetitoriui/pamokos/[id]" },
  "/teach/earnings": { lt: "/korepetitoriui/uzdarbis" },
  "/teach/profile": { lt: "/korepetitoriui/profilis" },

  "/admin": { lt: "/admin" },
  "/admin/requests": { lt: "/admin/uzklausos" },
  "/admin/requests/[id]": { lt: "/admin/uzklausos/[id]" },
  "/admin/applications": { lt: "/admin/paraiskos" },
  "/admin/applications/[id]": { lt: "/admin/paraiskos/[id]" },
  "/admin/users": { lt: "/admin/naudotojai" },
  "/admin/lessons": { lt: "/admin/pamokos" },
  "/admin/payments": { lt: "/admin/mokejimai" },
  "/admin/reviews": { lt: "/admin/atsiliepimai" },
  "/admin/promo-codes": { lt: "/admin/nuolaidu-kodai" },
  "/admin/reports": { lt: "/admin/ataskaitos" },
} as const;

export type RouteId = keyof typeof pathnames;

/** Public, indexable pages with no dynamic segment. Feeds the sitemap once it is switched on. */
export const indexableRoutes = [
  "/",
  "/how-it-works",
  "/subjects",
  "/tutors",
  "/pricing",
  "/faq",
  "/become-a-tutor",
  "/contact",
  "/request",
  "/legal/privacy",
  "/legal/terms",
  "/legal/cookies",
] as const satisfies readonly RouteId[];

export type PathRedirect = { from: string; to: string; permanent: boolean };

/**
 * Old public paths that must keep working after a slug change, for example:
 * { from: "/mokytojai", to: "/korepetitoriai", permanent: true }
 */
export const redirects: readonly PathRedirect[] = [];
