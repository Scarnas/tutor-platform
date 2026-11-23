import { expect, test } from "@playwright/test";
import { authFile, linkIn, uniqueEmail, waitForEmail } from "./support";

const password = "ilgas-slaptazodis-1";

test("a tutor applies, is approved by an admin and becomes bookable", async ({ page, browser }) => {
  const email = uniqueEmail("mokytoja");
  const name = `Živilė Ąžuolaitė ${Date.now()}`;

  await page.goto("/tapk-korepetitoriumi");
  await page.getByLabel("Vardas ir pavardė").fill(name);
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Telefono numeris").fill("+370 612 34567");
  await page.getByLabel("Slaptažodis").fill(password);
  await page.getByLabel("Istorija").check();
  await page.getByLabel("Pageidaujamas įkainis, eurais už valandą").fill("21");
  await page.getByLabel("Išsilavinimas ir darbo patirtis").fill("E2E testo įrašas.");
  await page.getByLabel("Kodėl norite dirbti korepetitoriumi?").fill("E2E testo įrašas.");
  await page.getByRole("checkbox", { name: /Sutinku su/ }).check();
  await page.getByRole("button", { name: "Pateikti paraišką" }).click();
  await expect(page.getByText("Paraišką gavome")).toBeVisible();

  // Not public before approval.
  await page.goto("/korepetitoriai/istorija");
  await expect(page.getByText(name)).toHaveCount(0);

  await waitForEmail("admin@tutorbase.test", "Nauja korepetitoriaus paraiška");
  const verification = await waitForEmail(email, "Patvirtinkite el. pašto adresą");
  await page.goto(linkIn(verification, "patvirtinti-el-pasta"));
  await page.getByRole("button", { name: "Patvirtinti el. paštą" }).click();
  await expect(page).toHaveURL(/\/korepetitoriui$/);
  await expect(page.getByText("Paraiška laukia peržiūros")).toBeVisible();

  // The tutor sets a weekly schedule while waiting.
  await page.getByRole("link", { name: "Nustatyti grafiką" }).click();
  await page.getByLabel("Pirmadienis, 1 tarpas: nuo").fill("15:00");
  await page.getByLabel("Pirmadienis, 1 tarpas: iki").fill("19:00");
  await page.getByRole("button", { name: "Išsaugoti grafiką" }).click();
  await expect(page.getByText("Grafikas išsaugotas.")).toBeVisible();

  // Overlapping windows are refused.
  await page.getByLabel("Pirmadienis, 2 tarpas: nuo").fill("18:00");
  await page.getByLabel("Pirmadienis, 2 tarpas: iki").fill("20:00");
  await page.getByRole("button", { name: "Išsaugoti grafiką" }).click();
  await expect(page.getByText("laiko tarpai persidengia")).toBeVisible();

  const adminContext = await browser.newContext({ storageState: authFile("admin") });
  const admin = await adminContext.newPage();
  await admin.goto("/admin/paraiskos");
  await admin.getByRole("link", { name }).click();
  await expect(admin.getByText("E2E testo įrašas.").first()).toBeVisible();
  await admin.getByRole("button", { name: "Patvirtinti", exact: true }).click();
  await expect(admin.getByText("Patvirtintas", { exact: true })).toBeVisible();
  await expect(admin.getByRole("button", { name: "Sustabdyti profilį" })).toBeVisible();
  await adminContext.close();

  await waitForEmail(email, "Jūsų paraiška patvirtinta");
  await page.goto("/korepetitoriai/istorija");
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
  await expect(page.getByText("nuo 21 € / val.")).toBeVisible();
});

test.describe("after a lesson", () => {
  test("the tutor completes it with notes, the family reviews it, an admin publishes the review", async ({
    browser,
  }) => {
    const tutorContext = await browser.newContext({ storageState: authFile("tutor") });
    const tutor = await tutorContext.newPage();
    await tutor.goto("/korepetitoriui");
    await expect(
      tutor.getByRole("heading", { name: "Pamokos, kurias reikia užbaigti" }),
    ).toBeVisible();
    await tutor
      .getByRole("link", { name: /Matematika/ })
      .first()
      .click();
    await tutor.getByRole("button", { name: "Pamoka įvyko" }).click();
    await expect(tutor.getByText("Įvyko", { exact: true })).toBeVisible();

    await tutor
      .getByLabel("Kas nagrinėta ir kaip sekėsi")
      .fill("Kvadratinės lygtys. Sekėsi gerai.");
    await tutor.getByLabel("Namų darbai").fill("12 ir 13 uždaviniai.");
    await tutor.getByRole("button", { name: "Išsaugoti pastabas" }).click();
    await expect(tutor.getByText("Pastabos išsaugotos.")).toBeVisible();
    await tutor.goto("/korepetitoriui/uzdarbis");
    await expect(tutor.getByText("18,75 €")).toBeVisible();
    await tutorContext.close();

    const guardianContext = await browser.newContext({ storageState: authFile("guardian") });
    const guardian = await guardianContext.newPage();
    await guardian.goto("/paskyra/pamokos");
    await guardian.getByRole("link", { name: /Įvyko/ }).first().click();
    await expect(guardian.getByText("Kvadratinės lygtys. Sekėsi gerai.")).toBeVisible();
    await expect(guardian.getByText("12 ir 13 uždaviniai.")).toBeVisible();
    await guardian
      .getByLabel("Atsiliepimas", { exact: true })
      .fill("Aiškiai paaiškino kvadratines lygtis.");
    await guardian.getByRole("button", { name: "Pateikti atsiliepimą" }).click();
    await expect(guardian.getByText("Jūsų atsiliepimas (5 iš 5)")).toBeVisible();

    // Not public until moderated.
    await guardian.goto("/korepetitorius/jonas-pavyzdys");
    await expect(guardian.getByText("Atsiliepimų dar nėra")).toBeVisible();
    await guardianContext.close();

    const adminContext = await browser.newContext({ storageState: authFile("admin") });
    const admin = await adminContext.newPage();
    await admin.goto("/admin/atsiliepimai");
    await expect(admin.getByText("Aiškiai paaiškino kvadratines lygtis.")).toBeVisible();
    await admin.getByRole("button", { name: "Paskelbti" }).click();
    await expect(admin.getByText("Atsiliepimų šioje skiltyje nėra.")).toBeVisible();

    await admin.goto("/korepetitorius/jonas-pavyzdys");
    await expect(admin.getByText("„Aiškiai paaiškino kvadratines lygtis.“")).toBeVisible();
    await adminContext.close();
  });
});
