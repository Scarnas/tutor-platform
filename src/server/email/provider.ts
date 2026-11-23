import nodemailer from "nodemailer";
import { Resend } from "resend";
import { env } from "@/config/env";

export type EmailAttachment = { filename: string; content: string; contentType: string };

export type EmailMessage = {
  to: string;
  subject: string;
  html: string;
  text: string;
  replyTo?: string;
  attachments?: EmailAttachment[];
};

/** The seam between the app and whichever service delivers mail. */
export interface EmailProvider {
  send(message: EmailMessage): Promise<{ messageId: string | null }>;
}

function smtpProvider(): EmailProvider {
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return {
    async send(message) {
      const info = await transport.sendMail({ from: env.EMAIL_FROM, ...message });
      return { messageId: info.messageId ?? null };
    },
  };
}

function resendProvider(apiKey: string): EmailProvider {
  const resend = new Resend(apiKey);
  return {
    async send({ attachments, replyTo, ...message }) {
      const { data, error } = await resend.emails.send({
        from: env.EMAIL_FROM,
        ...message,
        replyTo,
        attachments: attachments?.map((attachment) => ({
          filename: attachment.filename,
          content: Buffer.from(attachment.content, "utf8"),
          contentType: attachment.contentType,
        })),
      });
      if (error) throw new Error(`Resend rejected the message: ${error.name}`);
      return { messageId: data?.id ?? null };
    },
  };
}

let provider: EmailProvider | undefined;

export function getEmailProvider(): EmailProvider {
  provider ??=
    env.EMAIL_PROVIDER === "resend" && env.RESEND_API_KEY
      ? resendProvider(env.RESEND_API_KEY)
      : smtpProvider();
  return provider;
}
