import path from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

// Not tagged @smoke: the pitch lives in the showcase, a design aid and not a deploy health check.

const VIEWPORTS = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
] as const;
const THEMES = ["light", "dark"] as const;
const FORMATS = [7, 8, 11] as const;

// Screenshots are evidence for docs/design/evidence: written only when asked.
const EVIDENCE_DIR = path.join(__dirname, "..", "..", "docs", "design", "evidence");
async function shot(target: Locator, name: string) {
  if (process.env.E2E_EVIDENCE) await target.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
}

const demo = (page: Page) => page.getByRole("group", { name: "Formato" }).locator("..");
const pitch = (page: Page) => page.locator(".formation-pitch");
const magnets = (page: Page) => pitch(page).locator('[data-place="pitch"]');
const magnet = (page: Page, id: string) => pitch(page).locator(`[data-player-id="${id}"]`);
const bench = (page: Page, id: string) => page.locator(`[data-place="bench"][data-player-id="${id}"]`);
const swapBar = (page: Page) => page.getByRole("group", { name: "Confirmar el intercambio" });
const substitutionBar = (page: Page) => page.getByRole("group", { name: "Confirmar el cambio" });

async function open(page: Page, theme: (typeof THEMES)[number], size: (typeof VIEWPORTS)[number]) {
  await page.setViewportSize(size);
  await page.goto(`/muestrario?theme=${theme}`);
  await expect(pitch(page)).toBeVisible();
  await demo(page).scrollIntoViewIfNeeded();
}

async function chooseFormat(page: Page, format: (typeof FORMATS)[number]) {
  await page.getByRole("button", { name: `Fútbol ${format}`, exact: true }).click();
  await expect(page.getByRole("button", { name: `Fútbol ${format}`, exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(magnets(page)).toHaveCount(format);
}

const boxOf = async (locator: Locator) => {
  const box = await locator.boundingBox();
  expect(box).not.toBeNull();
  return box!;
};

/** A magnet's top-left corner relative to the pitch, so page scrolling does not move it. */
const offsetIn = async (page: Page, locator: Locator) => {
  const [item, field] = [await boxOf(locator), await boxOf(pitch(page))];
  return { x: item.x - field.x, y: item.y - field.y };
};

/** Every magnet box, the pitch box and the page overflow for the formation currently shown. */
async function checkLayout(page: Page, label: string, minSize: number) {
  // Let the 220 ms slot transition finish before measuring.
  await page.waitForTimeout(350);
  const field = await boxOf(pitch(page));
  const boxes: { id: string; x: number; y: number; width: number; height: number }[] = [];
  const total = await magnets(page).count();
  for (let i = 0; i < total; i++) {
    const item = magnets(page).nth(i);
    const box = await boxOf(item);
    boxes.push({ id: (await item.getAttribute("data-player-id")) ?? String(i), ...box });
  }

  for (const box of boxes) {
    expect(box.width, `${label} ${box.id} width`).toBeGreaterThanOrEqual(minSize);
    expect(box.height, `${label} ${box.id} height`).toBeGreaterThanOrEqual(minSize);
    expect(box.x, `${label} ${box.id} inside left`).toBeGreaterThanOrEqual(field.x - 0.5);
    expect(box.y, `${label} ${box.id} inside top`).toBeGreaterThanOrEqual(field.y - 0.5);
    expect(box.x + box.width, `${label} ${box.id} inside right`).toBeLessThanOrEqual(field.x + field.width + 0.5);
    expect(box.y + box.height, `${label} ${box.id} inside bottom`).toBeLessThanOrEqual(field.y + field.height + 0.5);
  }
  for (let i = 0; i < boxes.length; i++) {
    for (let j = i + 1; j < boxes.length; j++) {
      const a = boxes[i]!;
      const b = boxes[j]!;
      const overlaps = a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
      expect(overlaps, `${label}: ${a.id} overlaps ${b.id}`).toBe(false);
    }
  }

  const { scrollWidth, clientWidth } = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(scrollWidth, `${label} overflow`).toBeLessThanOrEqual(clientWidth);
}

async function formationIds(page: Page): Promise<string[]> {
  return page.getByRole("combobox", { name: "Formación" }).locator("option").evaluateAll((options) => options.map((o) => (o as HTMLOptionElement).value));
}

for (const size of VIEWPORTS) {
  for (const theme of THEMES) {
    test.describe(`pitch at ${size.width}px, ${theme}`, () => {
      test("every catalog formation fits: no overflow, no overlap, inside the pitch, big enough targets", async ({ page }) => {
        await open(page, theme, size);
        for (const format of FORMATS) {
          await chooseFormat(page, format);
          const select = page.getByRole("combobox", { name: "Formación" });
          const ids = await formationIds(page);
          expect(ids.length, `formations for F${format}`).toBeGreaterThan(0);
          for (const id of ids) {
            await select.selectOption(id);
            const compact = (await pitch(page).getAttribute("data-density")) === "compact";
            expect(compact, `${id} density`).toBe(format === 11);
            await checkLayout(page, id, compact ? 44 : 64);
          }
        }
      });

      test("the pitch keeps the same aspect ratio", async ({ page }) => {
        await open(page, theme, size);
        const box = await boxOf(pitch(page));
        expect(box.height / box.width).toBeCloseTo(5 / 4, 1);
      });
    });
  }
}

test.describe("pitch interaction", () => {
  test.beforeEach(async ({ page }) => {
    await open(page, "light", VIEWPORTS[1]);
  });

  test("role labels only show on empty slots", async ({ page }) => {
    // The demo always fills every slot: no role text, no empty slot.
    await expect(pitch(page).locator("[data-empty]")).toHaveCount(0);
    await expect(pitch(page)).not.toContainText(/\b(POR|DEF|MED|DEL)\b/);
  });

  test("a single selection shows no bar; its partners pulse; tapping it again cancels", async ({ page }) => {
    await magnet(page, "d2").click();
    await expect(magnet(page, "d2")).toHaveAttribute("aria-pressed", "true");
    await expect(swapBar(page)).toHaveCount(0);
    await expect(substitutionBar(page)).toHaveCount(0);
    await expect(pitch(page).locator("[data-candidate]")).toHaveCount(6);
    await expect(pitch(page).getByRole("status")).toContainText("Toca a otro jugador del campo");
    await shot(demo(page), "d4-select-390-light");

    await magnet(page, "d2").click();
    await expect(magnet(page, "d2")).toHaveAttribute("aria-pressed", "false");
    await expect(pitch(page).locator("[data-candidate]")).toHaveCount(0);
  });

  test("two taps open the swap bar; confirming swaps the places", async ({ page }) => {
    const [was2, was3] = [await offsetIn(page, magnet(page, "d2")), await offsetIn(page, magnet(page, "d3"))];
    await magnet(page, "d2").click();
    await magnet(page, "d3").click();
    await expect(swapBar(page)).toBeVisible();
    await expect(swapBar(page)).toContainText("Adrián B.");
    await expect(swapBar(page)).toContainText("Martín C.");
    await expect(page.getByRole("button", { name: "Intercambiar" })).toBeFocused();
    await expect(page.locator('[role="group"][aria-label^="Confirmar"]')).toHaveCount(1);
    await shot(demo(page), "d4-swap-390-light");

    await page.getByRole("button", { name: "Intercambiar" }).click();
    await expect(swapBar(page)).toHaveCount(0);
    await page.waitForTimeout(350);
    const [d2, d3] = [await offsetIn(page, magnet(page, "d2")), await offsetIn(page, magnet(page, "d3"))];
    expect(Math.abs(d2.x - was3.x)).toBeLessThan(1.5);
    expect(Math.abs(d2.y - was3.y)).toBeLessThan(1.5);
    expect(Math.abs(d3.x - was2.x)).toBeLessThan(1.5);
    expect(Math.abs(d3.y - was2.y)).toBeLessThan(1.5);
  });

  test("dragging a pitch magnet onto another opens the swap bar", async ({ page }) => {
    await magnet(page, "d4").dragTo(magnet(page, "d5"));
    await expect(swapBar(page)).toBeVisible();
    await expect(swapBar(page)).toContainText("Leo M.");
    await expect(swapBar(page)).toContainText("Nico F.");
    await expect(substitutionBar(page)).toHaveCount(0);

    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(swapBar(page)).toHaveCount(0);
  });

  test("the keyboard reproduces the swap and Escape cancels returning focus to the anchor", async ({ page }) => {
    await magnet(page, "d2").focus();
    await page.keyboard.press("Enter");
    await expect(magnet(page, "d2")).toHaveAttribute("aria-pressed", "true");
    await page.keyboard.press("Tab");
    await expect(magnet(page, "d3")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(swapBar(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Intercambiar" })).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(swapBar(page)).toHaveCount(0);
    await expect(magnet(page, "d2")).toBeFocused();
    await expect(magnet(page, "d2")).toHaveAttribute("aria-pressed", "false");

    // Enter on Intercambiar confirms.
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await expect(swapBar(page)).toHaveCount(0);
    await expect(pitch(page).locator("[data-candidate]")).toHaveCount(0);
  });

  test("a third tap restarts the selection on another pitch magnet, with one bar at most", async ({ page }) => {
    await magnet(page, "d2").click();
    await magnet(page, "d3").click();
    await expect(swapBar(page)).toBeVisible();

    await magnet(page, "d6").click();
    await expect(swapBar(page)).toHaveCount(0);
    await expect(magnet(page, "d6")).toHaveAttribute("aria-pressed", "true");
    await expect(magnet(page, "d2")).toHaveAttribute("aria-pressed", "false");
    await expect(page.locator('[role="group"][aria-label^="Confirmar"]')).toHaveCount(0);
  });

  test("a bench tap turns the swap into a substitution, never two bars", async ({ page }) => {
    await magnet(page, "d2").click();
    await magnet(page, "d3").click();
    await expect(swapBar(page)).toBeVisible();

    await bench(page, "b12").click();
    await expect(swapBar(page)).toHaveCount(0);
    await expect(substitutionBar(page)).toBeVisible();
    await expect(substitutionBar(page)).toContainText("Sale Martín C.");
    await expect(substitutionBar(page)).toContainText("Entra Bruno H.");
    await expect(page.locator('[role="group"][aria-label^="Confirmar"]')).toHaveCount(1);
  });

  test("formation change re-slots the magnets", async ({ page }) => {
    const select = page.getByRole("combobox", { name: "Formación" });
    const ids = await formationIds(page);
    expect(ids.length).toBeGreaterThan(1);
    const before = await offsetIn(page, magnet(page, "d7"));
    let moved = false;
    for (const id of ids.slice(1)) {
      await select.selectOption(id);
      await page.waitForTimeout(350);
      const after = await offsetIn(page, magnet(page, "d7"));
      if (Math.abs(after.x - before.x) > 1 || Math.abs(after.y - before.y) > 1) moved = true;
    }
    expect(moved).toBe(true);
  });

  test("no pitch component carries the marker token", async ({ page }) => {
    await magnet(page, "d2").click();
    await magnet(page, "d3").click();
    await expect(pitch(page).locator('.formation-pitch[class*="marker"], .formation-slot[class*="marker"]')).toHaveCount(0);
    await expect(swapBar(page).locator('[class*="marker"]')).toHaveCount(0);
  });
});

test.describe("pitch motion", () => {
  test("slides in about 220 ms and pulses the partners of a lifted magnet", async ({ page }) => {
    await open(page, "light", VIEWPORTS[1]);
    const duration = await page.locator(".formation-slot").first().evaluate((el) => getComputedStyle(el).transitionDuration);
    const ms = Number.parseFloat(duration) * (duration.endsWith("ms") ? 1 : 1000);
    expect(ms).toBeGreaterThanOrEqual(200);
    expect(ms).toBeLessThanOrEqual(250);

    await magnet(page, "d2").click();
    const pulse = magnet(page, "d3").locator(".magnet-disc");
    await expect.poll(() => pulse.evaluate((el) => getComputedStyle(el).animationName)).toContain("magnet-candidate");

    await magnet(page, "d2").click();
    await expect.poll(() => pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });

  test("reduced motion: no slide and no pulse", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await open(page, "light", VIEWPORTS[1]);
    const duration = await page.locator(".formation-slot").first().evaluate((el) => getComputedStyle(el).transitionDuration);
    expect(Number.parseFloat(duration)).toBe(0);

    await magnet(page, "d2").click();
    const pulse = magnet(page, "d3").locator(".magnet-disc");
    expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("pitch evidence", () => {
  for (const size of [VIEWPORTS[1], VIEWPORTS[2]]) {
    for (const theme of THEMES) {
      test(`screens at ${size.width}px, ${theme}`, async ({ page }) => {
        await open(page, theme, size);
        await shot(demo(page), `d4-f7-${size.width}-${theme}`);
        await chooseFormat(page, 8);
        await shot(demo(page), `d4-f8-${size.width}-${theme}`);
        await chooseFormat(page, 11);
        await shot(demo(page), `d4-f11-${size.width}-${theme}`);
        await expect(pitch(page)).toHaveAttribute("data-density", "compact");
        if (size.width === 390) {
          await magnet(page, "d2").click();
          await shot(demo(page), `d4-select-${size.width}-${theme}`);
          await magnet(page, "d3").click();
          await expect(swapBar(page)).toBeVisible();
          await shot(demo(page), `d4-swap-${size.width}-${theme}`);
        }
      });
    }
  }
});
