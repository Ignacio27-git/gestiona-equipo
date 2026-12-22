import { devices, expect, test, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it. Not
// tagged @smoke: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "team-stats e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Estadisticas ${stamp}`;
const COACH: Account = { email: `estadisticas-${stamp}@club.test`, displayName: `E2E Estadisticas ${stamp}`, password: "stats-password-1" };

const FORMAT = FORMAT_PRESETS.F7;
const MINUTE = 60_000;
const DAY = new Date().toISOString().slice(0, 10);
// Everyone who starts plays every period: that many whole minutes per match.
const MATCH_MINUTES = FORMAT.periods * FORMAT.periodMinutes;

// Squad in manual order. Goals: Lucía 2, Paula 1, Marta 0, so each sort gives a different order.
const MANUAL = ["Marta", "Lucía", "Paula"];
const GOALS_DESC = ["Lucía", "Paula", "Marta"];
const GOALS_ASC = ["Marta", "Paula", "Lucía"];

const bodyNames = (page: Page) => page.locator("tbody tr th").evaluateAll((cells) => cells.map((cell) => cell.firstElementChild?.textContent ?? ""));
const header = (page: Page, name: string) => page.getByRole("columnheader", { name });

/** The header lies inside the scroll region and not under the sticky name column (the page reloads at scroll 0). */
async function expectHeaderInView(page: Page, name: string) {
  await expect
    .poll(() =>
      page.evaluate((label) => {
        const region = document.querySelector('[role="region"]') as HTMLElement;
        const sticky = region.querySelector("th[data-sticky]") as HTMLElement;
        const target = Array.from(region.querySelectorAll("th")).find((cell) => cell.textContent?.trim().startsWith(label)) as HTMLElement;
        const box = target.getBoundingClientRect();
        const area = region.getBoundingClientRect();
        return box.left >= sticky.getBoundingClientRect().right - 1 && box.right <= area.right + 1;
      }, name),
    )
    .toBe(true);
}

test.describe.serial("a coach reads the season stats of the team", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  const statsUrl = () => `/equipos/${teamId}/estadisticas`;

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    const admin = adminClient(localEnv());
    coachId = await ensureCoach(admin, COACH);

    const team = await admin.from("teams").insert({ name: TEAM, format: FORMAT }).select("id").single();
    expect(team.error).toBeNull();
    teamId = team.data?.id as string;
    expect((await admin.from("memberships").insert({ team_id: teamId, user_id: coachId })).error).toBeNull();

    const players = await admin
      .from("players")
      .insert(MANUAL.map((name, index) => ({ team_id: teamId, name, sort_order: index })))
      .select("id, name");
    expect(players.error).toBeNull();
    const id = (name: string) => players.data?.find((row) => row.name === name)?.id as string;

    const matches = await admin
      .from("matches")
      .insert(["Uno", "Dos", "Roto"].map((key) => ({ team_id: teamId, opponent: `${key} ${stamp}`, is_home: true, match_date: DAY, format: FORMAT })))
      .select("id, opponent");
    expect(matches.error).toBeNull();

    const start = Date.now() - 4 * 60 * MINUTE;
    const half = FORMAT.periodMinutes * MINUTE;
    const seed = async (key: string, scorers: string[]) => {
      const matchId = matches.data?.find((row) => row.opponent === `${key} ${stamp}`)?.id as string;
      const events = [
        { id: `${key}-lineup`, at: start - MINUTE, type: "lineup-set", starters: [id("Lucía"), id("Paula")], bench: [id("Marta")] },
        { id: `${key}-s1`, at: start, type: "period-started" },
        ...scorers.map((name, index) => ({ id: `${key}-g${index}`, at: start + (index + 1) * MINUTE, type: "goal-scored", scorer: id(name) })),
        { id: `${key}-e1`, at: start + half, type: "period-ended" },
        { id: `${key}-s2`, at: start + half + 5 * MINUTE, type: "period-started" },
        { id: `${key}-e2`, at: start + 2 * half + 5 * MINUTE, type: "period-ended" },
      ];
      const rows = events.map((event, index) => ({ match_id: matchId, team_id: teamId, event_id: event.id, sequence: index + 1, at: event.at, event }));
      expect((await admin.from("match_events").insert(rows)).error).toBeNull();
    };
    await seed("Uno", ["Lucía", "Paula"]);
    await seed("Dos", ["Lucía"]);
    // A stored event with a fractional instant (the append RPC cannot produce one): that match is skipped, not fatal.
    const brokenId = matches.data?.find((row) => row.opponent === `Roto ${stamp}`)?.id as string;
    const broken = { id: "roto-s1", at: 1000.5, type: "period-started" };
    expect((await admin.from("match_events").insert({ match_id: brokenId, team_id: teamId, event_id: "roto-s1", sequence: 1, at: 1000, event: broken })).error).toBeNull();

    const context = await browser.newContext({ ...devices["Pixel 7"], baseURL });
    page = await context.newPage();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto("/entrar");
    await page.getByLabel("Correo").fill(COACH.email);
    await page.getByLabel("Contraseña").fill(COACH.password);
    await page.getByRole("button", { name: "Entrar" }).click();
    await expect(page).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    // Fictitious data only, but the local stack is reused between runs: leave it as found (matches cascade).
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.from("teams").delete().eq("name", TEAM);
    await page.context().close();
  });

  test("the hub leads to the stats, which list the whole squad in the manual order with their totals", async () => {
    await page.goto(`/equipos/${teamId}`);
    await page.getByRole("link", { name: "Estadísticas" }).click();
    await expect(page).toHaveURL(new RegExp(`/equipos/${teamId}/estadisticas$`));

    await expect(page.getByRole("heading", { level: 1, name: "Estadísticas" })).toBeVisible();
    await expect(page.getByText("Partidos terminados: 2")).toBeVisible();
    await expect(page.getByRole("status").filter({ hasText: "1 partido no se ha podido contar." })).toBeVisible();
    expect(await bodyNames(page)).toEqual(MANUAL);
    const lucia = page.getByRole("row", { name: /Lucía/ });
    await expect(lucia.getByRole("cell").nth(0)).toHaveText("2");
    await expect(lucia.getByRole("cell").nth(1)).toHaveText(String(2 * MATCH_MINUTES));
    await expect(lucia.getByRole("cell").nth(2)).toHaveText(String(MATCH_MINUTES));
    await expect(lucia.getByRole("cell").nth(3)).toHaveText("2");
    const marta = page.getByRole("row", { name: /Marta/ });
    await expect(marta.getByRole("cell").nth(0)).toHaveText("0");
    await expect(marta.getByRole("cell").nth(2)).toHaveText("—");
    // No shirt numbers were seeded: the last column says so with a dash too.
    await expect(marta.getByRole("cell").nth(4)).toHaveText("—");
  });

  test("the table fits a 360 px screen, with tap targets of at least 44 px", async () => {
    const widths = await page.evaluate(() => ({ scrollWidth: document.documentElement.scrollWidth, clientWidth: document.documentElement.clientWidth }));
    expect(widths.scrollWidth).toBeLessThanOrEqual(widths.clientWidth);
    const buttons = page.getByRole("columnheader").getByRole("button");
    expect(await buttons.count()).toBe(5);
    for (let index = 0; index < 5; index++) {
      const box = await buttons.nth(index).boundingBox();
      expect(box?.width).toBeGreaterThanOrEqual(44);
      expect(box?.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("tapping Goles sorts from most to least, a second tap reverses it, and the sorted header stays in view", async () => {
    await header(page, "Goles").getByRole("button").click();
    await expect(page).toHaveURL(/\?orden=goles-desc$/);
    expect(await bodyNames(page)).toEqual(GOALS_DESC);
    await expect(header(page, "Goles")).toHaveAttribute("aria-sort", "descending");
    await expectHeaderInView(page, "Goles");

    await header(page, "Goles").getByRole("button").click();
    await expect(page).toHaveURL(/\?orden=goles-asc$/);
    await expectHeaderInView(page, "Goles");
    expect(await bodyNames(page)).toEqual(GOALS_ASC);
    await expect(header(page, "Goles")).toHaveAttribute("aria-sort", "ascending");
  });

  test("the last order is remembered on this device: a reload without parameter keeps it", async () => {
    const cookies = await page.context().cookies();
    expect(cookies.find((cookie) => cookie.name === "stats-sort")?.value).toBe("goles-asc");

    await page.goto(statsUrl());

    expect(await bodyNames(page)).toEqual(GOALS_ASC);
    await expect(header(page, "Goles")).toHaveAttribute("aria-sort", "ascending");
  });

  test("?orden= wins over the cookie, and a made-up value falls back to the manual order without error", async () => {
    await page.goto(`${statsUrl()}?orden=nombre`);
    expect(await bodyNames(page)).toEqual(["Lucía", "Marta", "Paula"]);
    await expect(header(page, "Nombre")).toHaveAttribute("aria-sort", "ascending");

    const banana = await page.goto(`${statsUrl()}?orden=banana`);
    expect(banana?.status()).toBe(200);
    expect(await bodyNames(page)).toEqual(MANUAL);
    // No error message (Next's own route announcer is also an alert, so look for the page's text).
    await expect(page.getByText("No se ha podido completar")).toHaveCount(0);
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("a team that does not exist answers 404", async () => {
    const missing = await page.goto(`/equipos/00000000-0000-4000-8000-000000000000/estadisticas`);
    expect(missing?.status()).toBe(404);
  });
});
