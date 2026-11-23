import { expect, test } from "@playwright/test";
import { authFile, demo, waitForEmail } from "./support";

test.use({ storageState: authFile("guardian") });

test("a parent books a lesson from balance, gets a calendar file, then cancels for free", async ({
  page,
}) => {
  await page.goto("/korepetitorius/ona-pavyzdiene");
  await page.getByRole("link", { name: "Rinktis pamokos laiką" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pamokos rezervacija" })).toBeVisible();
  await expect(page.getByText("Pamokos kaina: 24,00 €")).toBeVisible();

  // A longer lesson is priced proportionally.
  await page.getByLabel("Trukmė").selectOption({ label: "90 min." });
  await page.getByRole("button", { name: "Rodyti laisvą laiką" }).click();
  await expect(page.getByText("Pamokos kaina: 36,00 €")).toBeVisible();

  // Submitting with no time chosen is stopped.
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page).toHaveURL(/\/rezervuoti\//);

  // Pick a slot two weeks out so cancelling is inside the free window.
  await page.getByRole("button", { name: "Kita savaitė" }).click();
  await page.getByRole("button", { name: "Kita savaitė" }).click();
  const slot = page.locator('label:visible:has(input[name="startsAt"])').first();
  const time = (await slot.innerText()).trim();
  await slot.click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();

  await expect(page).toHaveURL(/\/paskyra\/pamokos\/[0-9a-f-]{36}/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Lietuvių kalbos ir literatūros pamoka" }),
  ).toBeVisible();
  await expect(page.getByText("Patvirtinta")).toBeVisible();
  await expect(page.getByText(new RegExp(`${time}-`))).toBeVisible();
  await expect(page.getByRole("link", { name: "Atidaryti vaizdo skambutį" })).toBeVisible();

  const confirmation = await waitForEmail(demo("tevai"), "Pamoka patvirtinta");
  expect(confirmation.Attachments.map((file) => file.FileName)).toContain("pamoka.ics");
  await waitForEmail(demo("korepetitore"), "Nauja pamoka");

  await page.goto("/paskyra/balansas");
  await expect(page.getByText("114,00 €").first()).toBeVisible();
  await page.goBack();

  await page.getByRole("button", { name: "Atšaukti pamoką" }).click();
  const dialog = page.getByRole("dialog", { name: "Atšaukti pamoką" });
  await expect(dialog.getByText("bus grąžinta visa suma: 36,00 €")).toBeVisible();
  await dialog.getByLabel("Priežastis").fill("Pasikeitė planai");
  await dialog.getByRole("button", { name: "Taip, atšaukti" }).click();

  await expect(page.getByText("Atšaukė klientas")).toBeVisible();
  await expect(page.getByText("Priežastis: Pasikeitė planai")).toBeVisible();
  await waitForEmail(demo("tevai"), "Pamoka atšaukta");

  await page.goto("/paskyra/balansas");
  await expect(page.getByText("150,00 €").first()).toBeVisible();
  await expect(page.getByText("Grąžinta už atšauktą pamoką")).toBeVisible();
});

test("a lesson is moved to another free time", async ({ page }) => {
  await page.goto("/rezervuoti/petras-pavyzdaitis");
  await page.getByRole("button", { name: "Kita savaitė" }).click();
  await page.getByRole("button", { name: "Kita savaitė" }).click();
  await page.locator('label:visible:has(input[name="startsAt"])').first().click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page.getByText("Patvirtinta")).toBeVisible();

  await page.getByText("Perkelti pamoką").click();
  const form = page.locator("details[open]");
  await form.getByRole("button", { name: "Kita savaitė" }).click();
  await form.getByRole("button", { name: "Kita savaitė" }).click();
  await form.getByRole("button", { name: "Kita savaitė" }).click();
  await form.locator('label:visible:has(input[name="startsAt"])').last().click();
  await form.getByRole("button", { name: "Perkelti" }).click();

  await waitForEmail(demo("tevai"), "Pamoka perkelta");
});

test("a booked time disappears from the tutor's calendar", async ({ page }) => {
  await page.goto("/rezervuoti/marija-pavyzdyte");
  await page.getByRole("button", { name: "Kita savaitė" }).click();
  const slot = page.locator('label:visible:has(input[name="startsAt"])').first();
  const value = await slot.locator("input").getAttribute("value");
  await slot.click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page.getByText("Patvirtinta")).toBeVisible();

  await page.goto("/rezervuoti/marija-pavyzdyte");
  await expect(page.locator(`input[name="startsAt"][value="${value}"]`)).toHaveCount(0);
});

test("a weekly series is booked in one go and cancelled together", async ({ page }) => {
  await page.goto("/rezervuoti/ona-pavyzdiene");
  await page.getByLabel("Kartoti kas savaitę").selectOption({ label: "3 savaites iš eilės" });
  await page.getByRole("button", { name: "Rodyti laisvą laiką" }).click();
  await expect(page.getByText("3 pamokų kaina: 72,00 €")).toBeVisible();

  await page.getByRole("button", { name: "Kita savaitė" }).click();
  await page.locator('label:visible:has(input[name="startsAt"])').first().click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();

  await expect(page).toHaveURL(/\/paskyra\/pamokos\/[0-9a-f-]{36}/);
  await expect(page.getByText("Pamoka 1 iš 3 šioje savaitinėje serijoje.")).toBeVisible();
  const confirmation = await waitForEmail(demo("tevai"), "Rezervuotos 3 pamokos");
  expect(confirmation.Attachments.map((file) => file.FileName)).toContain("pamokos.ics");
  await waitForEmail(demo("korepetitore"), "Naujos 3 pamokos");

  await page.getByText("Atšaukti visas likusias 3 pamokas").click();
  await page.getByRole("button", { name: "Atšaukti 3 pamokas" }).click();
  await expect(page.getByText("Atšaukė klientas")).toBeVisible();

  // All three came back: the balance is what the two earlier bookings left.
  await page.goto("/paskyra/balansas");
  await expect(page.getByText("104,00 €").first()).toBeVisible();
});
