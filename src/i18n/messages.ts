import type { Locale } from "@/content/routes";

/** Message namespaces are split into one file per feature under messages/<locale>/. */
export const messageNamespaces = [
  "common",
  "errors",
  "domain",
  "public",
  "auth",
  "account",
  "booking",
  "teach",
  "admin",
  "emails",
] as const;

export type MessageNamespace = (typeof messageNamespaces)[number];
type Messages = Record<string, unknown>;

export async function loadMessages(locale: Locale): Promise<Messages> {
  const entries = await Promise.all(
    messageNamespaces.map(async (namespace) => {
      const loaded = (await import(`../../messages/${locale}/${namespace}.json`)) as {
        default: Messages;
      };
      return [namespace, loaded.default] as const;
    }),
  );
  return Object.fromEntries(entries);
}
