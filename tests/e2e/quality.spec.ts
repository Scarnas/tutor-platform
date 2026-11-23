import { expect, test } from "@playwright/test";
import { authFile } from "./support";

const PUBLIC_PAGES = [
  "/",
  "/kaip-tai-veikia",
  "/dalykai",
  "/korepetitoriai",
  "/korepetitoriai/matematika",
  "/korepetitorius/jonas-pavyzdys",
  "/kainos",
  "/duk",
  "/tapk-korepetitoriumi",
  "/kontaktai",
  "/uzklausa",
  "/privatumo-politika",
  "/taisykles",
  "/slapuku-politika",
];

test.describe("public pages", () => {
  for (const path of PUBLIC_PAGES) {
    test(`${path} is well-formed`, async ({ page }) => {
      const consoleErrors: string[] = [];
      page.on("console", (message) => {
        if (message.type() === "error") consoleErrors.push(message.text());
      });
      const response = await page.goto(path);
      expect(response?.status()).toBe(200);

      await expect(page.locator("html")).toHaveAttribute("lang", "lt");
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("main")).toHaveCount(1);
      await expect(page).toHaveTitle(/.+/);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
        "href",
        new RegExp(`${path === "/" ? "" : path}$`),
      );
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute(
        "content",
        /\/og\/default$/,
      );
      await expect(page.locator('meta[name="description"]').first()).toHaveAttribute(
        "content",
        /.+/,
      );

      expect(await page.locator("img:not([alt])").count()).toBe(0);
      const body = await page.locator("body").innerText();
      // House style applies to our own copy. Quoted reviews keep the families' own punctuation,
      // and legal texts follow Lithuanian drafting conventions ("toliau – Svetainė").
      const ownCopy = await page.locator("body").evaluate((element) => {
        const copy = element.cloneNode(true) as HTMLElement;
        copy
          .querySelectorAll("blockquote, [data-legal-text], script, style")
          .forEach((node) => node.remove());
        return copy.textContent ?? "";
      });
      expect(ownCopy).not.toMatch(/[—–]/);
      expect(body).not.toMatch(/\b(public|common|domain|errors)\.[a-zA-Z]+\.[a-zA-Z.]+/);
      expect(consoleErrors).toEqual([]);
    });
  }

  for (const width of [360, 768, 1280]) {
    test(`no horizontal scroll at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of [
        "/",
        "/korepetitoriai",
        "/korepetitorius/jonas-pavyzdys",
        "/kainos",
        "/uzklausa",
      ]) {
        await page.goto(path);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
        );
        expect(overflow, `${path} at ${width}px`).toBe(0);
      }
    });
  }
});

test("unknown public pages answer with a real 404", async ({ page }) => {
  for (const path of [
    "/nera-tokio-puslapio",
    "/korepetitorius/nera-tokio",
    "/korepetitoriai/nera-dalyko",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(404);
    await expect(
      page.getByRole("heading", { level: 1, name: "Tokio puslapio nėra" }),
    ).toBeVisible();
  }
});

test("Lithuanian letters are drawn by the self-hosted fonts, not a fallback", async ({ page }) => {
  const fontHosts = new Set<string>();
  page.on("request", (request) => {
    if (request.resourceType() === "font") fontHosts.add(new URL(request.url()).host);
  });
  await page.goto("/");
  await page.evaluate(() => document.fonts.ready);

  const letters = "ąčęėįšųūž ĄČĘĖĮŠŲŪŽ";
  const supported = await page.evaluate((sample) => {
    const families = (selector: string) =>
      getComputedStyle(document.querySelector(selector) as Element)
        .fontFamily.split(",")[0]!
        .trim();
    return [families("h1"), families("body")].map((family) => ({
      family,
      ok: [...sample.replace(" ", "")].every((letter) =>
        document.fonts.check(`16px ${family}`, letter),
      ),
    }));
  }, letters);

  expect(supported.map((font) => font.family)).toEqual([
    expect.stringContaining("Schibsted"),
    expect.stringContaining("Schibsted"),
  ]);
  for (const font of supported) expect(font.ok, `${font.family} covers ${letters}`).toBe(true);
  expect([...fontHosts]).toEqual(["localhost:3100"]);
});

test("the site loads nothing from third parties and sets security headers", async ({ page }) => {
  const hosts = new Set<string>();
  page.on("request", (request) => hosts.add(new URL(request.url()).host));
  const response = await page.goto("/");
  await page.goto("/korepetitoriai");
  expect([...hosts]).toEqual(["localhost:3100"]);

  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toMatch(
    /script-src 'self' 'nonce-[^']+' 'strict-dynamic'/,
  );
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["strict-transport-security"]).toContain("max-age=");
  expect(headers["x-powered-by"]).toBeUndefined();

  const cookies = await page.context().cookies();
  expect(cookies).toEqual([]);
});

test("the cookie notice is keyboard reachable and stays dismissed", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Slapukai" })).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Pereiti prie turinio" })).toBeFocused();
  await page.getByRole("button", { name: "Tik būtinieji" }).click();
  await expect(page.getByRole("heading", { name: "Slapukai" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Slapukai" })).toHaveCount(0);
});

test("the mobile menu opens, traps focus and closes with Escape", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Atidaryti meniu" }).click();
  const menu = page.getByRole("dialog", { name: "Meniu" });
  await expect(menu.getByRole("link", { name: "Kainos" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
});

test.describe("access control", () => {
  test("anonymous visitors are sent to sign in", async ({ page }) => {
    for (const path of ["/paskyra", "/korepetitoriui", "/admin", "/admin/naudotojai"]) {
      await page.goto(path);
      await expect(page).toHaveURL(/\/prisijungti/);
    }
    expect((await page.request.get("/api/account/export")).status()).toBe(401);
  });

  test.describe("as a guardian", () => {
    test.use({ storageState: authFile("guardian") });

    test("other areas redirect home and unknown lessons are not found", async ({ page }) => {
      await page.goto("/admin/mokejimai");
      await expect(page).toHaveURL(/\/paskyra$/);
      await page.goto("/korepetitoriui/uzdarbis");
      await expect(page).toHaveURL(/\/paskyra$/);

      // Signed-in pages stream behind a skeleton, so the status is already sent; what matters
      // is that nothing about the lesson is shown.
      await page.goto("/paskyra/pamokos/00000000-0000-4000-8000-000000000000");
      await expect(
        page.getByRole("heading", { level: 1, name: "Tokio puslapio nėra" }),
      ).toBeVisible();
    });

    test("the data export contains the account and nothing secret", async ({ page }) => {
      const response = await page.request.get("/api/account/export");
      expect(response.status()).toBe(200);
      const text = await response.text();
      expect(JSON.parse(text).account.email).toBe("tevai@demo.tutorbase.test");
      expect(text).not.toMatch(/argon2|passwordHash|tokenHash/);
    });
  });
});

test.describe("site insights", () => {
  test("visits are counted anonymously and shown to the admin", async ({ page, browser }) => {
    const batches: string[] = [];
    page.on("request", (request) => {
      if (request.url().endsWith("/api/events")) batches.push(request.postData() ?? "");
    });
    // Each page reports shortly after it becomes interactive, or as it is left.
    for (const path of [
      "/?utm_source=e2e-test",
      "/korepetitoriai?subject=matematika&maxPrice=15",
      "/nera-tokio-puslapio",
    ]) {
      const reported = page.waitForRequest((request) => request.url().endsWith("/api/events"));
      await page.goto(path);
      await reported;
    }
    expect(batches.join()).not.toMatch(/utm_source=|maxPrice=|cookie/i);
    expect(await page.context().cookies()).toEqual([]);
    expect(await page.evaluate(() => localStorage.length + sessionStorage.length)).toBe(0);

    expect((await page.request.get("/api/admin/insights/export?dataset=events")).status()).toBe(
      401,
    );

    const admin = await browser.newContext({ storageState: authFile("admin") });
    let csv = "";
    await expect
      .poll(
        async () => {
          const response = await admin.request.get("/api/admin/insights/export?dataset=events");
          expect(response.status()).toBe(200);
          expect(response.headers()["content-type"]).toContain("text/csv");
          csv = await response.text();
          return csv;
        },
        { timeout: 15_000 },
      )
      .toMatch(/page\.not_found/);
    expect(csv).toMatch(/page\.view,[0-9a-f-]{36},\/,\/,,e2e-test,,,desktop/);
    expect(csv).toMatch(/tutors\.search,.*matematika.*""maxPrice"":15/);
    expect(csv).toContain("/nera-tokio-puslapio");
    expect((await admin.request.get("/api/admin/insights/export?dataset=users")).status()).toBe(
      400,
    );

    const reports = await admin.newPage();
    for (const [tab, heading] of [
      ["traffic", "Lankomiausi puslapiai"],
      ["demand", "Ko ieškoma korepetitorių sąraše"],
      ["funnel", "Nuo užklausos formos iki pamokos"],
      ["health", "Puslapių greitis"],
    ]) {
      await reports.goto(`/admin/ataskaitos?rodyti=${tab}`);
      await expect(reports.getByRole("heading", { level: 2, name: heading })).toBeVisible();
    }
    await reports.goto("/admin/ataskaitos?rodyti=traffic");
    await expect(reports.getByRole("rowheader", { name: "/korepetitoriai" })).toBeVisible();
    await admin.close();
  });

  test("a visitor who asks not to be tracked sends nothing", async ({ browser }) => {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      Object.defineProperty(navigator, "globalPrivacyControl", { value: true });
    });
    const page = await context.newPage();
    let sent = 0;
    page.on("request", (request) => {
      if (request.url().endsWith("/api/events")) sent += 1;
    });
    await page.goto("/");
    await page.goto("/korepetitoriai");
    await page.waitForTimeout(3000);
    await page.goto("/kainos");
    expect(sent).toBe(0);
    await context.close();
  });
});
