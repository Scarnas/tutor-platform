import { render } from "@react-email/render";
import { createTranslator } from "next-intl";
import { defaultLocale, locales, type Locale } from "@/content/routes";
import { loadMessages } from "@/i18n/messages";
import type { EmailMessage } from "./provider";
import { EmailShell, emailPlainText } from "./shell";
import { buildEmail, type EmailTemplateName, type Translate } from "./templates";

const isLocale = (value: string): value is Locale => (locales as readonly string[]).includes(value);

/** Renders a queued email in the recipient's locale. */
export async function renderEmail(
  template: EmailTemplateName,
  payload: unknown,
  to: string,
  requestedLocale: string,
): Promise<EmailMessage> {
  const locale = isLocale(requestedLocale) ? requestedLocale : defaultLocale;
  const translator = createTranslator({ locale, messages: await loadMessages(locale) });
  // Message keys are not statically typed across the split catalogue, hence the widening.
  const t: Translate = (key, values) => translator(key as never, values as never);

  const built = buildEmail(template, payload, { t, locale });
  const signature = t("emails.signature");
  const html = await render(
    <EmailShell
      locale={locale}
      siteName={t("common.siteName")}
      signature={signature}
      content={built.content}
    />,
  );

  return {
    to,
    subject: built.subject,
    html,
    text: emailPlainText(built.content, signature),
    replyTo: built.replyTo,
    attachments: built.attachments,
  };
}
