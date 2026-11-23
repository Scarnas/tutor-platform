import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { authFile } from "./support";

test("a tutor uploads a portrait and it goes public once an admin approves it", async ({
  browser,
}) => {
  const portrait = await sharp({
    create: { width: 800, height: 1000, channels: 3, background: "#2f5fd0" },
  })
    .jpeg()
    .toBuffer();

  const tutor = await browser.newContext({ storageState: authFile("tutor") });
  const page = await tutor.newPage();
  await page.goto("/korepetitoriui/profilis");
  await expect(page.getByText("Nuotraukos dar nėra")).toBeVisible();

  // A file that only claims to be a picture is refused.
  await page.getByLabel("Nuotraukos failas").setInputFiles({
    name: "portretas.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("this is not a picture"),
  });
  await page.getByRole("button", { name: "Įkelti nuotrauką" }).click();
  await expect(page.getByText("nepavyko perskaityti kaip nuotraukos")).toBeVisible();

  await page.getByLabel("Nuotraukos failas").setInputFiles({
    name: "portretas.jpg",
    mimeType: "image/jpeg",
    buffer: portrait,
  });
  await page.getByRole("button", { name: "Įkelti nuotrauką" }).click();
  await expect(page.getByText("laukia peržiūros").first()).toBeVisible();
  const pending = page.getByRole("img", { name: "Jonas Pavyzdys, korepetitoriaus nuotrauka" });
  await expect(pending).toBeVisible();
  const pendingUrl = new URL((await pending.getAttribute("src")) ?? "", page.url()).pathname;

  // Until it is approved, nobody else can fetch it and the public profile shows initials.
  const visitor = await browser.newContext();
  const publicPage = await visitor.newPage();
  expect((await visitor.request.get(pendingUrl)).status()).toBe(404);
  await publicPage.goto("/korepetitorius/jonas-pavyzdys");
  await expect(publicPage.getByRole("img", { name: /inicialai/ })).toBeVisible();

  const admin = await browser.newContext({ storageState: authFile("admin") });
  const adminPage = await admin.newPage();
  await adminPage.goto("/admin");
  await adminPage.getByText("1 nuotrauka laukia peržiūros").waitFor();
  await adminPage.goto("/admin/paraiskos?rodyti=photos");
  await expect(
    adminPage.getByRole("img", { name: "Jonas Pavyzdys, įkelta nuotrauka" }),
  ).toBeVisible();
  await adminPage.getByRole("button", { name: "Patvirtinti" }).click();
  await expect(adminPage.getByText("Peržiūros laukiančių nuotraukų nėra.")).toBeVisible();

  await publicPage.reload();
  const published = publicPage.getByRole("img", {
    name: "Jonas Pavyzdys, korepetitoriaus nuotrauka",
  });
  await expect(published).toBeVisible();
  const response = await visitor.request.get(pendingUrl);
  expect(response.status()).toBe(200);
  expect(response.headers()["content-type"]).toBe("image/webp");
  expect(response.headers()["cache-control"]).toContain("public");
  expect(await published.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBe(512);

  await publicPage.goto("/korepetitoriai");
  await expect(
    publicPage.getByRole("img", { name: "Jonas Pavyzdys, korepetitoriaus nuotrauka" }),
  ).toBeVisible();

  // The tutor can take it down again.
  await page.reload();
  await expect(page.getByText("Ši nuotrauka rodoma jūsų viešame profilyje.")).toBeVisible();
  await page.getByRole("button", { name: "Pašalinti nuotrauką" }).click();
  await expect(page.getByText("Nuotraukos dar nėra")).toBeVisible();
  expect((await visitor.request.get(pendingUrl)).status()).toBe(404);

  await Promise.all([tutor.close(), visitor.close(), admin.close()]);
});
