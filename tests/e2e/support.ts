import { expect, type Page } from "@playwright/test";

export const PASSWORD = "tutorbase-demo-2026";
export const demo = (account: string): string => `${account}@demo.tutorbase.test`;
export const authFile = (role: "guardian" | "tutor" | "admin"): string =>
  `tests/e2e/.auth/${role}.json`;

const MAILPIT = process.env.MAILPIT_URL ?? "http://localhost:8025";

type MailpitSummary = { ID: string; Subject: string; Created: string };
type MailpitMessage = {
  Subject: string;
  Text: string;
  Attachments: { FileName: string; ContentType: string }[];
};

/**
 * Waits for an email to arrive in Mailpit, which proves the worker actually sent it.
 * With `atLeast`, waits for that many matching emails and returns the newest of them.
 */
export async function waitForEmail(
  to: string,
  subjectPart: string,
  atLeast = 1,
): Promise<MailpitMessage> {
  let found: MailpitMessage | undefined;
  await expect
    .poll(
      async () => {
        const response = await fetch(
          `${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
        );
        const { messages } = (await response.json()) as { messages: MailpitSummary[] };
        const matches = messages
          .filter((message) => message.Subject.includes(subjectPart))
          .toSorted((a, b) => b.Created.localeCompare(a.Created));
        const match = matches[0];
        if (!match || matches.length < atLeast) return false;
        found = (await (
          await fetch(`${MAILPIT}/api/v1/message/${match.ID}`)
        ).json()) as MailpitMessage;
        return true;
      },
      { message: `email to ${to} with subject containing "${subjectPart}"`, timeout: 20_000 },
    )
    .toBe(true);
  return found as MailpitMessage;
}

export function linkIn(message: MailpitMessage, pathPart: string): string {
  const match = new RegExp(`https?://[^\\s]*${pathPart}[^\\s]*`).exec(message.Text);
  if (!match) throw new Error(`No link containing ${pathPart} in email "${message.Subject}"`);
  return match[0];
}

export async function signIn(page: Page, email: string, password = PASSWORD): Promise<void> {
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page).not.toHaveURL(/prisijungti/);
}

/** A unique address per run, so repeated runs never collide. */
export const uniqueEmail = (prefix: string): string => `${prefix}.${Date.now()}@e2e.tutorbase.test`;
