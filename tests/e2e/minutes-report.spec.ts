import fs from "node:fs";
import path from "node:path";

import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it. Not
// tagged @smoke: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "minutes-report e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Informe ${stamp}`;
const COACH: Account = { email: `informe-${stamp}@club.test`, displayName: `E2E Informe ${stamp}`, password: "live-password-1" };

// Fictitious names, none a substring of another.
const SQUAD = [
  { name: "Lucía", position: "GK", number: 1 },
  { name: "Mario", position: "DEF", number: 4 },
  { name: "Carmen", position: "DEF", number: 5 },
  { name: "Diego", position: "MID", number: 8 },
  { name: "Elena", position: "MID", number: 10 },
  { name: "Fran", position: "FWD", number: 9 },
  { name: "Gema", position: "FWD", number: 11 },
  { name: "Hugo", position: "DEF", number: 14 },
] as const;
const STARTERS = ["Lucía", "Mario", "Carmen", "Diego", "Elena", "Fran", "Gema"] as const;
const BENCH = ["Hugo"] as const;

const FORMAT = FORMAT_PRESETS.F7;
const MINUTE = 60_000;
const DAY = new Date().toISOString().slice(0, 10);

const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
] as const;

// Screenshots are evidence (the Playwright MCP was unavailable): written only when asked, like live-match.spec.ts.
const EVIDENCE_DIR = path.join(__dirname, "..", "..", "docs", "design", "evidence");
async function shot(page: Page, name: string) {
  if (process.env.E2E_EVIDENCE) await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: true });
}

const slug = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const fileNameFor = (opponent: string) => `${slug(TEAM)}-vs-${slug(opponent)}-${DAY}.pdf`;

async function signIn(page: Page, account: Pick<Account, "email" | "password">) {
  await page.goto("/entrar");
  await page.getByLabel("Correo").fill(account.email);
  await page.getByLabel("Contraseña").fill(account.password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

async function newPage(browser: Browser, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ ...devices["Pixel 7"], baseURL });
  return context.newPage();
}

/** No horizontal scroll and every visible button at least 44 x 44 px, with its label inside it (D-39, R4.16). */
async function expectLayout(page: Page, label: string) {
  const widths = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }));
  expect(widths.scrollWidth, `${label} overflows horizontally`).toBeLessThanOrEqual(widths.clientWidth);

  const targets = page.locator("button:visible, a[data-tone]:visible");
  const total = await targets.count();
  expect(total, `${label} has targets`).toBeGreaterThan(0);
  for (let i = 0; i < total; i++) {
    const box = await targets.nth(i).boundingBox();
    expect(box, `${label} target ${i} has a box`).not.toBeNull();
    const name = (await targets.nth(i).getAttribute("aria-label")) ?? (await targets.nth(i).innerText());
    expect(box!.width, `${label} "${name}" width`).toBeGreaterThanOrEqual(44);
    expect(box!.height, `${label} "${name}" height`).toBeGreaterThanOrEqual(44);
    const clipped = await targets.nth(i).evaluate((el) => {
      const text = el.querySelector("span") ?? el;
      const outer = el.getBoundingClientRect();
      const inner = text.getBoundingClientRect();
      return inner.left < outer.left - 0.5 || inner.right > outer.right + 0.5;
    });
    expect(clipped, `${label} "${name}" label stays inside its button`).toBe(false);
  }
}

async function readDownload(page: Page, click: () => Promise<void>) {
  const [download] = await Promise.all([page.waitForEvent("download"), click()]);
  const filePath = await download.path();
  const bytes = fs.readFileSync(filePath);
  return { name: download.suggestedFilename(), text: bytes.toString("latin1") };
}

/** Removes the Web Share API before any script runs, as in a browser that cannot share files. */
function withoutShare(page: Page) {
  return page.addInitScript(() => {
    Object.defineProperty(Navigator.prototype, "share", { configurable: true, value: undefined });
    Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: undefined });
  });
}

/** Replaces the Web Share API with one that records what it was given (name, type, size of each file). */
function withRecordingShare(page: Page) {
  return page.addInitScript(() => {
    const shared: { name: string; type: string; size: number }[][] = [];
    (window as unknown as { __shared: typeof shared }).__shared = shared;
    Object.defineProperty(Navigator.prototype, "canShare", { configurable: true, value: () => true });
    Object.defineProperty(Navigator.prototype, "share", {
      configurable: true,
      value: async (data: { files?: File[] }) => {
        shared.push((data.files ?? []).map((file) => ({ name: file.name, type: file.type, size: file.size })));
      },
    });
  });
}

const reportSection = (page: Page) => page.getByRole("region", { name: "Informe de minutos" });
const scoreboard = (page: Page) => page.getByRole("group", { name: "Marcador" });

test.describe.serial("a coach shares the minutes report of a finished match", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  const matchIds = new Map<string, string>();
  const opponent = (key: string) => `${key} ${stamp}`;
  const consoleUrl = (key: string) => `/equipos/${teamId}/partidos/${matchIds.get(key)}/directo`;
  const matchUrl = (key: string) => `/equipos/${teamId}/partidos/${matchIds.get(key)}`;

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    const admin = adminClient(localEnv());
    coachId = await ensureCoach(admin, COACH);

    const team = await admin.from("teams").insert({ name: TEAM, format: FORMAT_PRESETS.F7 }).select("id").single();
    expect(team.error).toBeNull();
    teamId = team.data?.id as string;
    const kit = await admin.from("kits").insert({ team_id: teamId, name: "Home" }).select("id").single();
    expect(kit.error).toBeNull();
    const kitId = kit.data?.id as string;
    expect((await admin.from("memberships").insert({ team_id: teamId, user_id: coachId })).error).toBeNull();

    const playerIds = new Map<string, string>();
    for (const [index, member] of SQUAD.entries()) {
      const player = await admin
        .from("players")
        .insert({ team_id: teamId, name: member.name, position: member.position, sort_order: index })
        .select("id")
        .single();
      expect(player.error).toBeNull();
      const id = player.data?.id as string;
      playerIds.set(member.name, id);
      const number = await admin.from("player_kit_numbers").insert({ team_id: teamId, player_id: id, kit_id: kitId, number: member.number });
      expect(number.error).toBeNull();
    }

    // Four matches: played to the end (active), played to the end and archived, still running, running and archived.
    const archivedAt = new Date().toISOString();
    const specs = [
      { key: "Terminado", archived: false },
      { key: "Archivado terminado", archived: true },
      { key: "En juego", archived: false },
      { key: "Archivado sin terminar", archived: true },
    ];
    const matches = await admin
      .from("matches")
      .insert(
        specs.map((spec) => ({
          team_id: teamId,
          opponent: opponent(spec.key),
          is_home: true,
          kit_id: kitId,
          match_date: DAY,
          format: FORMAT,
          archived_at: spec.archived ? archivedAt : null,
        })),
      )
      .select("id, opponent");
    expect(matches.error).toBeNull();
    for (const spec of specs) matchIds.set(spec.key, matches.data?.find((row) => row.opponent === opponent(spec.key))?.id as string);

    const seed = async (key: string, events: readonly Record<string, unknown>[]) => {
      const matchId = matchIds.get(key) as string;
      const bench = BENCH.map((name) => playerIds.get(name));
      const rows = events.map((event, index) => {
        const stored = event.type === "lineup-set" ? { ...event, starters: STARTERS.map((name) => playerIds.get(name)), bench } : event;
        return { match_id: matchId, team_id: teamId, event_id: event.id as string, sequence: index + 1, at: event.at as number, event: stored };
      });
      expect((await admin.from("match_events").insert(rows)).error).toBeNull();
    };

    const start = Date.now() - 4 * 60 * MINUTE;
    const half = FORMAT.periodMinutes * MINUTE;
    const played = (prefix: string) => [
      { id: `${prefix}-lineup-${stamp}`, at: start - MINUTE, type: "lineup-set" },
      { id: `${prefix}-start-1-${stamp}`, at: start, type: "period-started" },
      { id: `${prefix}-end-1-${stamp}`, at: start + half, type: "period-ended" },
      { id: `${prefix}-start-2-${stamp}`, at: start + half + 5 * MINUTE, type: "period-started" },
      { id: `${prefix}-end-2-${stamp}`, at: start + 2 * half + 5 * MINUTE, type: "period-ended" },
    ];
    await seed("Terminado", played("t"));
    await seed("Archivado terminado", played("a"));

    const kickoff = Date.now() - (12 * MINUTE + 30_000);
    const running = (prefix: string) => [
      { id: `${prefix}-lineup-${stamp}`, at: kickoff - MINUTE, type: "lineup-set" },
      { id: `${prefix}-start-${stamp}`, at: kickoff, type: "period-started" },
    ];
    await seed("En juego", running("r"));
    await seed("Archivado sin terminar", running("u"));

    page = await newPage(browser, baseURL);
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, COACH);
    await expect(page).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    // Fictitious data only, but the local stack is reused between runs: leave it as found (matches cascade).
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.from("teams").delete().eq("name", TEAM);
    await page.context().close();
  });

  test("a match in progress offers no report, neither in the console nor on its page (S2.12a, S2.13b)", async () => {
    await page.goto(consoleUrl("En juego"));
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Compartir informe" })).toHaveCount(0);

    await page.goto(matchUrl("En juego"));
    await expect(page.getByRole("heading", { level: 1, name: opponent("En juego") })).toBeVisible();
    await expect(reportSection(page)).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toHaveCount(0);
  });

  test("an archived match that never ended has no report either", async () => {
    await page.goto(matchUrl("Archivado sin terminar"));
    await expect(page.getByText("Este partido está archivado.")).toBeVisible();
    await expect(reportSection(page)).toHaveCount(0);
  });

  test("without file sharing the console offers only «Descargar PDF», which saves the report (S2.7c, S2.12b)", async () => {
    const plain = await page.context().newPage();
    await withoutShare(plain);
    await plain.goto(consoleUrl("Terminado"));
    await expect(plain.getByText("Partido terminado")).toBeVisible();

    const download = plain.getByRole("button", { name: "Descargar PDF" });
    await expect(download).toBeEnabled();
    await expect(plain.getByRole("button", { name: "Compartir informe" })).toHaveCount(0);

    const file = await readDownload(plain, () => download.click());
    expect(file.name).toBe(fileNameFor(opponent("Terminado")));
    expect(file.text.startsWith("%PDF-")).toBe(true);
    expect(file.text).toContain("Informe de minutos");
    expect(file.text).toContain(`${TEAM} 0 \u0096 0 ${opponent("Terminado")}`);
    expect(file.text).toContain("Lucía");
    await plain.close();
  });

  test("with file sharing «Compartir informe» hands the pdf to the share sheet and «Descargar PDF» stays (S2.7a)", async () => {
    const sharing = await page.context().newPage();
    await withRecordingShare(sharing);
    await sharing.goto(consoleUrl("Terminado"));
    await expect(sharing.getByText("Partido terminado")).toBeVisible();

    await expect(sharing.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    await sharing.getByRole("button", { name: "Compartir informe" }).click();

    await expect
      .poll(() => sharing.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared.length))
      .toBe(1);
    const [files] = await sharing.evaluate(() => (window as unknown as { __shared: { name: string; type: string; size: number }[][] }).__shared);
    expect(files).toHaveLength(1);
    expect(files![0]).toMatchObject({ name: fileNameFor(opponent("Terminado")), type: "application/pdf" });
    expect(files![0]!.size).toBeGreaterThan(1000);
    await sharing.close();
  });

  test("a correction after the end makes the next report carry the new score (S2.12c)", async () => {
    const plain = await page.context().newPage();
    await withoutShare(plain);
    await plain.goto(consoleUrl("Terminado"));
    await expect(scoreboard(plain)).toContainText("0–0");
    await expect(plain.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();

    await plain.getByRole("button", { name: "Gol del rival" }).click();
    await expect(scoreboard(plain)).toContainText("0–1");

    const download = plain.getByRole("button", { name: "Descargar PDF" });
    await expect(download).toBeEnabled();
    // The scoreboard shows the tap before the report is rebuilt from the stored log: ask again until the pdf carries it.
    await expect
      .poll(async () => (await readDownload(plain, () => download.click())).text.includes(`${TEAM} 0 \u0096 1 ${opponent("Terminado")}`))
      .toBe(true);
    await plain.close();
  });

  test("the match page of a finished match shows its score and the report, archived or not (S2.13a)", async () => {
    for (const key of ["Terminado", "Archivado terminado"]) {
      const plain = await page.context().newPage();
      await withoutShare(plain);
      await plain.goto(matchUrl(key));
      await expect(reportSection(plain)).toContainText(`${TEAM} `);
      const download = reportSection(plain).getByRole("button", { name: "Descargar PDF" });
      await expect(download).toBeEnabled();
      const file = await readDownload(plain, () => download.click());
      expect(file.name).toBe(fileNameFor(opponent(key)));
      expect(file.text.startsWith("%PDF-")).toBe(true);
      expect(file.text).toContain("Lucía");
      await plain.close();
    }
  });

  for (const size of SIZES) {
    test(`the report fits ${size.width}px in the console and on the match page: no horizontal scroll, 44px targets (D-39)`, async () => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.setViewportSize(size);

      await page.goto(consoleUrl("Terminado"));
      await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
      await page.getByRole("button", { name: "Descargar PDF" }).scrollIntoViewIfNeeded();
      await expectLayout(page, `console report ${size.width}`);
      await shot(page, `report-console-${size.width}-light`);

      await page.goto(matchUrl("Archivado terminado"));
      await expect(reportSection(page).getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
      await expectLayout(page, `match page report ${size.width}`);
      await shot(page, `report-match-${size.width}-light`);
    });
  }
});
