import { expect, test } from "@playwright/test";
import { authFile } from "./support";

test.describe("as a tutor", () => {
  test.use({ storageState: authFile("tutor") });

  test("a window can be limited to odd weeks, and an even-week one may share its hours", async ({
    page,
  }) => {
    await page.goto("/korepetitoriui/grafikas");
    await expect(
      page.getByText(/Ši savaitė, nuo .+ iki .+, yra (lyginė|nelyginė)\./),
    ).toBeVisible();

    const row = (index: number) => ({
      from: page.getByLabel(`Sekmadienis, ${index} tarpas: nuo`),
      to: page.getByLabel(`Sekmadienis, ${index} tarpas: iki`),
      weeks: page.getByLabel(`Sekmadienis, ${index} tarpas: kuriomis savaitėmis`),
    });
    await row(2).from.fill("06:00");
    await row(2).to.fill("07:00");
    await row(2).weeks.selectOption({ label: "Nelyginėmis savaitėmis" });
    await row(3).from.fill("06:30");
    await row(3).to.fill("07:30");
    await row(3).weeks.selectOption({ label: "Lyginėmis savaitėmis" });
    await page.getByRole("button", { name: "Išsaugoti grafiką" }).click();
    await expect(page.getByText("Grafikas išsaugotas.")).toBeVisible();

    // Saved windows come back sorted by start time, so they now fill the first two rows.
    await page.reload();
    await expect(row(1).from).toHaveValue("06:00");
    await expect(row(1).weeks).toHaveValue("odd");
    await expect(row(2).from).toHaveValue("06:30");
    await expect(row(2).weeks).toHaveValue("even");

    // The same hours every week would clash with both.
    await row(2).weeks.selectOption({ label: "Kas savaitę" });
    await page.getByRole("button", { name: "Išsaugoti grafiką" }).click();
    await expect(page.getByText(/Tos pačios dienos laiko tarpai persidengia/)).toBeVisible();

    // Leave the demo schedule as it was.
    await page.reload();
    for (const index of [1, 2]) {
      await row(index).from.fill("");
      await row(index).to.fill("");
    }
    await page.getByRole("button", { name: "Išsaugoti grafiką" }).click();
    await expect(page.getByText("Grafikas išsaugotas.")).toBeVisible();
  });
});

test("a request for a university subject asks for no school class", async ({ page }) => {
  await page.goto("/uzklausa");
  await page.getByLabel("Dalykas").selectOption({ label: "Aukštoji matematika" });
  await expect(page.getByLabel("Klasė arba lygis")).toHaveCount(0);
  await expect(page.getByText("Šio dalyko mokome studentus")).toBeVisible();

  await page.getByLabel("Dalykas").selectOption({ label: "Matematika" });
  await expect(page.getByLabel("Klasė arba lygis")).toBeVisible();
});
