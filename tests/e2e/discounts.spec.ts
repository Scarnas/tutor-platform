import { expect, test } from "@playwright/test";
import { authFile } from "./support";

test("an admin creates a promo code and a client sees the lower price", async ({ browser }) => {
  const code = `E2E${Date.now().toString().slice(-8)}`;

  const admin = await browser.newContext({ storageState: authFile("admin") });
  const adminPage = await admin.newPage();
  await adminPage.goto("/admin/nuolaidu-kodai");
  await adminPage.getByLabel("Kodas", { exact: true }).fill(code.toLowerCase());
  await adminPage.getByLabel("Dydis").fill("50");
  await adminPage.getByRole("button", { name: "Sukurti kodą" }).click();
  await expect(adminPage.getByText("Nuolaidos kodas sukurtas.")).toBeVisible();
  const row = adminPage.getByRole("row", { name: new RegExp(code) });
  await expect(row.getByText("50 %")).toBeVisible();
  await expect(row.getByText("Galioja", { exact: true })).toBeVisible();

  // The same name cannot be used twice.
  await adminPage.getByLabel("Kodas", { exact: true }).fill(code);
  await adminPage.getByLabel("Dydis").fill("10");
  await adminPage.getByRole("button", { name: "Sukurti kodą" }).click();
  await expect(adminPage.getByText("Toks kodas jau yra.")).toBeVisible();

  const guardian = await browser.newContext({ storageState: authFile("guardian") });
  const page = await guardian.newPage();
  await page.goto("/rezervuoti/ona-pavyzdiene");
  await page.getByLabel("Nuolaidos kodas").fill("NERA-TOKIO");
  await page.getByRole("button", { name: "Rodyti laisvą laiką" }).click();
  await expect(page.getByText("Šis kodas negalioja arba jau panaudotas.")).toBeVisible();
  await expect(page.getByText("Pamokos kaina: 24,00 €")).toBeVisible();

  await page.getByLabel("Nuolaidos kodas").fill(code.toLowerCase());
  await page.getByRole("button", { name: "Rodyti laisvą laiką" }).click();
  await expect(page.getByText("Pamokos kaina: 24,00 € 12,00 €")).toBeVisible();
  await expect(page.getByText(`Pritaikytas nuolaidos kodas ${code}.`)).toBeVisible();

  // Switched off, it stops working at once.
  await row.getByRole("button", { name: "Išjungti" }).click();
  await expect(adminPage.getByText("Kodas išjungtas.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Šis kodas negalioja arba jau panaudotas.")).toBeVisible();

  await admin.close();
  await guardian.close();
});

test("the admin area for promo codes is closed to everyone else", async ({ browser }) => {
  const guardian = await browser.newContext({ storageState: authFile("guardian") });
  const page = await guardian.newPage();
  await page.goto("/admin/nuolaidu-kodai");
  await expect(page).toHaveURL(/\/paskyra$/);
  await guardian.close();
});
