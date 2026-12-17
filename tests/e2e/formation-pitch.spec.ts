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
  // Slots slide for 220 ms and the selected magnet lifts for 160 ms: shoot once they settle.
  if (process.env.E2E_EVIDENCE) {
    await target.page().waitForTimeout(350);
    await target.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`) });
  }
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

/** Compact magnets (dense pitch, narrow): the badge stays off the dorsal and minutes; the owed ring stays off the name. */
async function checkCompactDetails(page: Page, label: string) {
  const total = await magnets(page).count();
  let owedSeen = 0;
  for (let i = 0; i < total; i++) {
    const item = magnets(page).nth(i);
    const id = (await item.getAttribute("data-player-id")) ?? String(i);
    const disc = await boxOf(item.locator(".magnet-disc"));
    expect(Math.round(disc.width), `${label} ${id} compact disc`).toBe(44);
    for (const mark of [".magnet-delta", ".magnet-pt"]) {
      if ((await item.locator(mark).count()) === 0) continue;
      const badge = await boxOf(item.locator(mark));
      for (const part of [".type-magnet-number", ".magnet-minutes"]) {
        const text = await boxOf(item.locator(part));
        const overlaps = badge.x < text.x + text.width && text.x < badge.x + badge.width && badge.y < text.y + text.height && text.y < badge.y + badge.height;
        expect(overlaps, `${label} ${id}: ${mark} covers ${part}`).toBe(false);
      }
    }
    if ((await item.getAttribute("data-owed")) !== null) {
      owedSeen++;
      const ring = await item.locator(".magnet-disc").evaluate((el) => {
        const style = getComputedStyle(el);
        return { offset: Number.parseFloat(style.outlineOffset), width: Number.parseFloat(style.outlineWidth), style: style.outlineStyle };
      });
      expect(ring.style, `${label} ${id} owed ring`).toBe("dashed");
      const name = await boxOf(item.locator(".magnet-name"));
      expect(name.y, `${label} ${id}: owed ring touches the name`).toBeGreaterThanOrEqual(disc.y + disc.height + ring.offset + ring.width);
    }
  }
  return owedSeen;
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
            await expect(pitch(page), `${id} density`).toHaveAttribute("data-density", format === 11 ? "dense" : "regular");
            // Dense formations shrink only while the pitch is narrow: compact at 360/390, regular magnets at 1440.
            const compact = format === 11 && size.width < 1440;
            await checkLayout(page, id, compact ? 44 : 64);
            if (compact) await checkCompactDetails(page, id);
            else expect(Math.round((await boxOf(magnets(page).first().locator(".magnet-disc"))).width), `${id} regular disc`).toBeGreaterThanOrEqual(58);
          }
        }
      });

      if (size.width < 1440) {
        test("the compact F11 pitch has owed magnets, and their ring stays off the name", async ({ page }) => {
          await open(page, theme, size);
          await chooseFormat(page, 11);
          await page.waitForTimeout(350);
          expect(await checkCompactDetails(page, "f11"), "owed magnets in the demo").toBeGreaterThan(0);
        });
      }

      test("rows of five or six: two aligned sub-rows on a narrow pitch, one line on a wide one", async ({ page }) => {
        await open(page, theme, size);
        await chooseFormat(page, 11);
        const select = page.getByRole("combobox", { name: "Formación" });
        const rowOf = async (role: string, count: number) => {
          const centres: { x: number; y: number }[] = [];
          for (let i = 1; i <= count; i++) {
            const box = await boxOf(pitch(page).locator(`[data-slot="${role}-${i}"] [data-place="pitch"]`));
            centres.push({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
          }
          return centres;
        };
        for (const [id, role, count] of [
          ["f11-3-6-1", "mid", 6],
          ["f11-3-5-2", "mid", 5],
          ["f11-5-3-2", "def", 5],
          ["f11-5-4-1", "def", 5],
          ["f11-5-2-3", "def", 5],
        ] as const) {
          await select.selectOption(id);
          await page.waitForTimeout(350);
          const row = await rowOf(role, count);
          const bands = [...new Set(row.map((c) => Math.round(c.y)))].sort((a, b) => a - b);
          if (size.width < 1440) {
            expect(bands.length, `${id} y-bands on a narrow pitch`).toBe(2);
            const xsOf = (y: number) => row.filter((c) => Math.round(c.y) === y).map((c) => c.x);
            const [front, back] = [xsOf(bands[0] as number), xsOf(bands[1] as number)];
            for (const xs of [front, back]) expect([...xs].sort((a, b) => a - b), `${id} left to right`).toEqual(xs);
            const columns = (xs: number[]) => xs.map((x) => Math.round(x));
            if (count === 6) {
              // Two rows of three on the same columns.
              expect(columns(front), `${id} columns align`).toEqual(columns(back));
            } else {
              // Three on the columns plus two centred between them.
              expect(front.length).toBe(3);
              expect(back.length).toBe(2);
              for (const [i, x] of back.entries()) expect(x, `${id} pair ${i} between columns`).toBeCloseTo(((front[i] as number) + (front[i + 1] as number)) / 2, -1);
            }
          } else {
            expect(bands.length, `${id} bands on a wide pitch`).toBe(1);
          }
        }
      });

      if (size.width < 1440) {
        test("narrow pitch uses the full height: top band in the top 12%, bands evenly spaced", async ({ page }) => {
          await open(page, theme, size);
          for (const format of FORMATS) {
            await chooseFormat(page, format);
            const select = page.getByRole("combobox", { name: "Formación" });
            for (const id of await formationIds(page)) {
              await select.selectOption(id);
              await page.waitForTimeout(350);
              const field = await boxOf(pitch(page));
              // Centres give the bands; the topmost edge of a magnet, its badges and its name gives the clearance.
              const ys: number[] = [];
              let topEdge = Number.POSITIVE_INFINITY;
              for (let i = 0; i < format; i++) {
                const item = magnets(page).nth(i);
                const box = await boxOf(item);
                ys.push(Math.round(box.y + box.height / 2 - field.y));
                topEdge = Math.min(topEdge, box.y - field.y);
                for (const mark of [".magnet-delta", ".magnet-pt"]) {
                  if ((await item.locator(mark).count()) > 0) topEdge = Math.min(topEdge, (await boxOf(item.locator(mark))).y - field.y);
                }
              }
              const bands = [...new Set(ys)].sort((a, b) => a - b);
              expect(topEdge, `${id} top magnet stays inside the pitch`).toBeGreaterThanOrEqual(0);
              expect(topEdge, `${id} top band within the top 12% of the pitch`).toBeLessThanOrEqual(field.height * 0.12);
              const gaps = bands.slice(1).map((y, i) => y - (bands[i] as number));
              for (const gap of gaps) expect(Math.abs(gap - (gaps[0] as number)), `${id} even spacing`).toBeLessThanOrEqual(3);
            }
          }
        });
      }

      test("the swap bar labels fit their buttons", async ({ page }) => {
        await open(page, theme, size);
        await magnet(page, "d2").click();
        await magnet(page, "d3").click();
        await expect(swapBar(page)).toBeVisible();
        for (const name of ["Cancelar", "Intercambiar"]) {
          const button = swapBar(page).getByRole("button", { name });
          const box = await boxOf(button);
          expect(box.height, `${name} target height`).toBeGreaterThanOrEqual(44);
          const fit = await button.evaluate((el) => {
            const label = el.querySelector("span") as HTMLElement;
            const r = label.getBoundingClientRect();
            const b = el.getBoundingClientRect();
            return { scroll: el.scrollWidth, client: el.clientWidth, left: r.left - b.left, right: b.right - r.right };
          });
          expect(fit.scroll, `${name} button scrollWidth`).toBeLessThanOrEqual(fit.client);
          expect(fit.left, `${name} label left gap`).toBeGreaterThanOrEqual(4);
          expect(fit.right, `${name} label right gap`).toBeGreaterThanOrEqual(4);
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
        await expect(pitch(page)).toHaveAttribute("data-density", "dense");
        if (size.width === 390) {
          // Narrow pitch: the six-player midfield of 3-6-1 is drawn as two aligned sub-rows.
          await page.getByRole("combobox", { name: "Formación" }).selectOption("f11-3-6-1");
          await shot(demo(page), `d4-split-${size.width}-${theme}`);
          await page.getByRole("combobox", { name: "Formación" }).selectOption(await page.getByRole("combobox", { name: "Formación" }).locator("option").first().getAttribute("value") as string);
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
