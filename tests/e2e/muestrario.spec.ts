import { expect, test, type Page } from "@playwright/test";

// Not tagged @smoke: the showcase is a design aid, not a deploy health check.

const VIEWPORTS = [
  { name: "390", width: 390, height: 844 },
  { name: "1440", width: 1440, height: 900 },
] as const;

const BOARD = { light: "rgb(245, 248, 251)", dark: "rgb(13, 22, 38)" } as const;

const scopeBackground = (page: Page) =>
  page.getByTestId("theme-scope").evaluate((el) => getComputedStyle(el).backgroundColor);

for (const viewport of VIEWPORTS) {
  test.describe(`viewport ${viewport.name}`, () => {
    test.beforeEach(async ({ page }) => {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
    });

    for (const theme of ["light", "dark"] as const) {
      test(`has no horizontal overflow in the ${theme} theme`, async ({ page }) => {
        await page.goto(`/muestrario?theme=${theme}`);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

        const { scrollWidth, clientWidth } = await page.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));

        expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
      });
    }

    test("every button is at least 44px and the live-match controls at least 64px", async ({ page }) => {
      await page.goto("/muestrario");

      const buttons = page.getByRole("button");
      const count = await buttons.count();
      expect(count).toBeGreaterThan(10);
      for (let i = 0; i < count; i++) {
        const box = await buttons.nth(i).boundingBox();
        expect(box, `button ${i} has a box`).not.toBeNull();
        expect(box!.width, `button ${i} width`).toBeGreaterThanOrEqual(44);
        expect(box!.height, `button ${i} height`).toBeGreaterThanOrEqual(44);
      }

      for (const selector of ['[data-tone]', 'button[aria-label$="el reloj"]', '[data-place="pitch"]:not([data-density="dense"])']) {
        const targets = page.locator(selector);
        const total = await targets.count();
        expect(total, `${selector} present`).toBeGreaterThan(0);
        for (let i = 0; i < total; i++) {
          const box = await targets.nth(i).boundingBox();
          expect(box!.width, `${selector} ${i} width`).toBeGreaterThanOrEqual(64);
          expect(box!.height, `${selector} ${i} height`).toBeGreaterThanOrEqual(64);
        }
      }

      // Dense formations (F11) shrink to compact magnets only on a narrow pitch: exempt from the 64px rule, held to the 44px minimum.
      const compact = page.locator('[data-density="dense"]');
      for (let i = 0; i < (await compact.count()); i++) {
        const box = await compact.nth(i).boundingBox();
        expect(box!.width, `compact magnet ${i} width`).toBeGreaterThanOrEqual(44);
        expect(box!.height, `compact magnet ${i} height`).toBeGreaterThanOrEqual(44);
      }

      const bench = page.locator('[data-place="bench"]');
      for (let i = 0; i < (await bench.count()); i++) {
        const box = await bench.nth(i).boundingBox();
        expect(box!.width).toBeGreaterThanOrEqual(56);
        expect(box!.height).toBeGreaterThanOrEqual(56);
      }
    });

    test("shows a visible focus ring on every control while tabbing", async ({ page }) => {
      await page.goto("/muestrario");
      const total = await page.locator("button:not(:disabled)").count();

      for (let i = 0; i < total; i++) {
        await page.keyboard.press("Tab");
        const outline = await page.evaluate(() => {
          const style = getComputedStyle(document.activeElement as Element);
          return { style: style.outlineStyle, width: Number.parseFloat(style.outlineWidth) };
        });
        expect(outline.style, `focus ${i} outline style`).toBe("solid");
        expect(outline.width, `focus ${i} outline width`).toBeGreaterThanOrEqual(3);
      }
    });
  });
}

test.describe("theme resolution", () => {
  test("follows the OS scheme without an attribute", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/muestrario");
    await expect(page.getByTestId("theme-scope")).not.toHaveAttribute("data-theme");
    expect(await scopeBackground(page)).toBe(BOARD.dark);

    await page.emulateMedia({ colorScheme: "light" });
    expect(await scopeBackground(page)).toBe(BOARD.light);
  });

  test("?theme=light overrides a dark OS", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/muestrario?theme=light");
    await expect(page.getByTestId("theme-scope")).toHaveAttribute("data-theme", "light");
    expect(await scopeBackground(page)).toBe(BOARD.light);
  });

  test("?theme=bogus is treated as auto", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/muestrario?theme=bogus");
    await expect(page.getByTestId("theme-scope")).not.toHaveAttribute("data-theme");
    expect(await scopeBackground(page)).toBe(BOARD.dark);
  });

  test("the toggle cycles auto, light, dark and back to the OS scheme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/muestrario");
    const scope = page.getByTestId("theme-scope");
    const toggle = page.getByRole("button", { name: /^Tema:/ });

    await toggle.click();
    await expect(scope).toHaveAttribute("data-theme", "light");
    expect(await scopeBackground(page)).toBe(BOARD.light);

    await toggle.click();
    await expect(scope).toHaveAttribute("data-theme", "dark");
    expect(await scopeBackground(page)).toBe(BOARD.dark);

    await page.emulateMedia({ colorScheme: "light" });
    await toggle.click();
    await expect(scope).not.toHaveAttribute("data-theme");
    expect(await scopeBackground(page)).toBe(BOARD.light);
  });

  test("a reload without the query returns to the OS scheme", async ({ page }) => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.goto("/muestrario?theme=light");
    await page.goto("/muestrario");
    expect(await scopeBackground(page)).toBe(BOARD.dark);
  });
});

test("is excluded from search engines", async ({ page }) => {
  await page.goto("/muestrario");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("declares the viewport and one theme-color per scheme", async ({ page }) => {
  await page.goto("/muestrario");

  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute("content", /viewport-fit=cover/);
  const media = await page
    .locator('meta[name="theme-color"]')
    .evaluateAll((metas) => metas.map((meta) => meta.getAttribute("media")));
  expect(media).toEqual(
    expect.arrayContaining(["(prefers-color-scheme: light)", "(prefers-color-scheme: dark)"]),
  );
});

test("serves Archivo from /fonts and calls no third-party font host", async ({ page, baseURL }) => {
  const fontRequests: string[] = [];
  page.on("request", (request) => {
    if (request.resourceType() === "font" || /fonts\.(googleapis|gstatic)\.com/.test(request.url())) {
      fontRequests.push(request.url());
    }
  });

  await page.goto("/muestrario");
  await page.evaluate(() => document.fonts.ready);

  expect(fontRequests.length).toBeGreaterThan(0);
  const origin = new URL(baseURL as string).origin;
  for (const url of fontRequests) {
    expect(url.startsWith(`${origin}/fonts/`), url).toBe(true);
    expect(url.endsWith(".woff2"), url).toBe(true);
  }
  expect(await page.evaluate(() => document.fonts.check('800 19px Archivo'))).toBe(true);
});
