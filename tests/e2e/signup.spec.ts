import { expect, test } from "@playwright/test";
import { linkIn, signIn, uniqueEmail, waitForEmail } from "./support";

const password = "ilgas-slaptazodis-1";

test("a parent registers, verifies the email, adds a student and signs out", async ({ page }) => {
  const email = uniqueEmail("tevas");
  await page.goto("/registracija");

  await page.getByRole("button", { name: "Sukurti paskyrą" }).click();
  await expect(page.getByText("Slaptažodį turi sudaryti bent 10 simbolių.")).toBeVisible();
  await expect(page.getByText("Be šio sutikimo tęsti negalime.")).toBeVisible();

  await page.getByLabel("Vardas ir pavardė").fill("Ąžuolas Šimkus");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sukurti paskyrą" }).click();
  await expect(page.getByText("Patikrinkite el. paštą")).toBeVisible();

  await waitForEmail(email, "Patvirtinkite el. pašto adresą");

  // Signing in before verifying is refused.
  await page.goto("/prisijungti");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("button", { name: "Prisijungti" }).click();
  await expect(page.getByText("el. pašto adresas dar nepatvirtintas")).toBeVisible();

  // That attempt sent a fresh link and retired the first one, so the newest email is used.
  const message = await waitForEmail(email, "Patvirtinkite el. pašto adresą", 2);
  await page.goto(linkIn(message, "patvirtinti-el-pasta"));
  await page.getByRole("button", { name: "Patvirtinti el. paštą" }).click();
  await expect(page).toHaveURL(/\/paskyra$/);
  await expect(page.getByRole("heading", { level: 1, name: "Sveiki, Ąžuolas" })).toBeVisible();

  const session = (await page.context().cookies()).find(
    (cookie) => cookie.name === "tutorbase_session",
  );
  expect(session).toMatchObject({ httpOnly: true, sameSite: "Lax" });

  await page.getByRole("link", { name: "Pridėti mokinį" }).click();
  await page.getByLabel("Vardas", { exact: true }).fill("Ugnė");
  await page.getByLabel("Klasė arba lygis").selectOption({ label: "6 klasė" });
  await page.getByLabel("Gimimo metai").fill("2014");
  await page.getByRole("button", { name: "Pridėti mokinį" }).click();
  await expect(page.getByText("Be šio sutikimo tęsti negalime.")).toBeVisible();
  await page.getByRole("checkbox", { name: /Esu šio mokinio tėvas/ }).check();
  await page.getByRole("button", { name: "Pridėti mokinį" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "Ugnė" })).toBeVisible();

  // A new family is offered its first lesson free, with nothing to pay and no payment choice.
  await page.goto("/rezervuoti/jonas-pavyzdys");
  await expect(page.getByText("Pamokos kaina: 25,00 € nemokama")).toBeVisible();
  await expect(page.getByText("Ji galios dar 3 pamokoms.")).toBeVisible();
  await expect(page.getByRole("radio", { name: /Banko kortele/ })).toHaveCount(0);
  const slot = page.locator('label:visible:has(input[name="startsAt"])').first();
  await slot.click();
  await page.getByRole("button", { name: "Rezervuoti ir apmokėti" }).click();
  await expect(page).toHaveURL(/\/paskyra\/pamokos\/[0-9a-f-]{36}/);
  await expect(page.getByText("Patvirtinta")).toBeVisible();
  await expect(page.getByText("Pritaikyta naujo kliento nuolaida: 25,00 €")).toBeVisible();
  await page.goto("/rezervuoti/jonas-pavyzdys");
  await expect(page.getByText("Pamokos kaina: 25,00 € 20,00 €")).toBeVisible();

  await page.goto("/paskyra");
  await page.getByRole("button", { name: "Atsijungti" }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goto("/paskyra");
  await expect(page).toHaveURL(/\/prisijungti$/);
});

test("a forgotten password is reset through the emailed link", async ({ page }) => {
  const email = uniqueEmail("pamirsau");
  await page.goto("/registracija");
  await page.getByLabel("Vardas ir pavardė").fill("Eglė Ūsaitė");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Sukurti paskyrą" }).click();
  await waitForEmail(email, "Patvirtinkite el. pašto adresą");

  await page.goto("/pamirsau-slaptazodi");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByRole("button", { name: "Siųsti nuorodą" }).click();
  await expect(page.getByText("Jei paskyra su šiuo adresu yra")).toBeVisible();

  const message = await waitForEmail(email, "Slaptažodžio keitimas");
  const link = linkIn(message, "naujas-slaptazodis");
  await page.goto(link);
  await page.getByLabel("Naujas slaptažodis").fill("visai-kitas-slaptazodis");
  await page.getByLabel("Pakartokite slaptažodį").fill("visai-kitas-slaptazodis");
  await page.getByRole("button", { name: "Išsaugoti slaptažodį" }).click();
  await expect(page).toHaveURL(/\/paskyra$/);

  // The link works once.
  await page.context().clearCookies();
  await page.goto(link);
  await expect(page.getByText("Nuoroda nebegalioja", { exact: true })).toBeVisible();
  await signIn(page, email, "visai-kitas-slaptazodis");
});

test("an unknown address gets the same answer as a known one", async ({ page }) => {
  await page.goto("/pamirsau-slaptazodi");
  await page.getByLabel("El. paštas").fill(uniqueEmail("nera"));
  await page.getByRole("button", { name: "Siųsti nuorodą" }).click();
  await expect(page.getByText("Jei paskyra su šiuo adresu yra")).toBeVisible();
});
