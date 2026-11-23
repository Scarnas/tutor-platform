import { expect, test } from "@playwright/test";
import { authFile, uniqueEmail, waitForEmail } from "./support";

test("a visitor submits a request and both sides get an email", async ({ page }) => {
  const email = uniqueEmail("uzklausa");
  await page.goto("/uzklausa");
  await expect(page.getByText("1 žingsnis iš 5")).toBeVisible();

  // The browser's own validation stops an empty step.
  await page.getByRole("button", { name: "Toliau" }).click();
  await expect(page.getByText("1 žingsnis iš 5")).toBeVisible();

  await page.getByLabel("Dalykas").selectOption({ label: "Matematika" });
  await page.getByLabel("Klasė arba lygis").selectOption({ label: "10 klasė" });
  await page.getByRole("button", { name: "Toliau" }).click();

  await page.getByLabel("Pasiruošti PUPP").check();
  await page.getByRole("button", { name: "Toliau" }).click();

  await page.getByLabel("Nuotoliu", { exact: true }).check();
  await page.getByRole("button", { name: "Toliau" }).click();

  await page.getByLabel("Darbo dienomis vakare (17-21 val.)").check();
  await page.getByRole("button", { name: "Toliau" }).click();

  await expect(page.getByText("5 žingsnis iš 5")).toBeVisible();
  await page.getByLabel("Jūsų vardas ir pavardė").fill("Rūta Žemaitė");
  await page.getByLabel("El. paštas").fill(email);
  await page.getByLabel("Telefono numeris").fill("8 612 34567");
  await page.getByRole("checkbox", { name: /Sutinku, kad TutorBase tvarkytų/ }).check();
  await page.getByRole("button", { name: "Siųsti užklausą" }).click();

  await expect(page).toHaveURL(/\/uzklausa\/issiusta$/);
  await expect(page.getByRole("heading", { level: 1, name: "Užklausą gavome" })).toBeVisible();

  const confirmation = await waitForEmail(email, "Gavome jūsų užklausą");
  expect(confirmation.Text).toContain("matematikos pamokų (10 klasė)");
  await waitForEmail("admin@tutorbase.test", "Nauja užklausa: Matematika, 10 klasė");
});

test("a server-side error reopens the step that holds the field", async ({ page }) => {
  await page.goto("/uzklausa");
  await page.getByLabel("Dalykas").selectOption({ label: "Fizika" });
  await page.getByLabel("Klasė arba lygis").selectOption({ label: "9 klasė" });
  await page.getByRole("button", { name: "Toliau" }).click();
  await page.getByLabel("Užpildyti žinių spragas").check();
  await page.getByRole("button", { name: "Toliau" }).click();
  await page.getByLabel("Gyvai", { exact: true }).check();
  await page.getByRole("button", { name: "Toliau" }).click();
  await page.getByLabel("Savaitgaliais ryte (9-13 val.)").check();
  await page.getByRole("button", { name: "Toliau" }).click();
  await page.getByLabel("Jūsų vardas ir pavardė").fill("Tomas Tomaitis");
  await page.getByLabel("El. paštas").fill(uniqueEmail("klaida"));
  await page.getByLabel("Telefono numeris").fill("+370 612 34567");
  await page.getByRole("checkbox", { name: /Sutinku, kad TutorBase tvarkytų/ }).check();
  await page.getByRole("button", { name: "Siųsti užklausą" }).click();

  // In-person lessons need a city, which only the server checks.
  await expect(page.getByText("3 žingsnis iš 5")).toBeVisible();
  await expect(page.getByText("Užpildykite šį lauką.")).toBeVisible();
});

test.describe("admin matching", () => {
  test.use({ storageState: authFile("admin") });

  test("an admin matches a request to a suggested tutor and the family is emailed", async ({
    page,
  }) => {
    await page.goto("/admin/uzklausos");
    await page.getByRole("link", { name: "Matematika, 10 kl." }).first().click();
    await expect(page.getByRole("heading", { name: "Tinkami korepetitoriai" })).toBeVisible();
    const requester = await page.getByText(/^\S+@(e2e|demo)\.tutorbase\.test$/).innerText();

    await page.getByRole("button", { name: "Parinkti korepetitorių: Jonas Pavyzdys" }).click();
    await expect(page.getByText("Parinktas", { exact: true })).toBeVisible();
    await expect(page.getByText("Parinktas korepetitorius", { exact: true })).toBeVisible();
    await waitForEmail(requester, "Parinkome jums korepetitorių");
  });
});
