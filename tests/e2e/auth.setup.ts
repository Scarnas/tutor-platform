import { test as setup } from "@playwright/test";
import { authFile, demo, signIn } from "./support";

/** Signs in once per role and saves the session, so the specs do not repeat the login form. */
const accounts = { guardian: "tevai", tutor: "korepetitorius", admin: "admin" } as const;

for (const [role, account] of Object.entries(accounts) as [keyof typeof accounts, string][]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    await signIn(page, demo(account));
    await page.context().storageState({ path: authFile(role) });
  });
}
