import { devices, expect, test, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Runs against the production build with a real service worker and the local Supabase stack (it creates its own team,
// matches and account); a deployed target skips it. Not tagged @smoke: the smoke run has no database to write to.
test.skip(resolveE2eTarget(process.env).remote, "pwa-offline e2e runs against the local Supabase stack only");

const stamp = Date.now().toString(36);
const TEAM = `E2E Offline ${stamp}`;
const COACH: Account = { email: `offline-${stamp}@club.test`, displayName: `E2E Offline ${stamp}`, password: "offline-password-1" };

// Fictitious names only.
const SQUAD = ["Lucía", "Mario", "Carmen", "Diego", "Elena", "Fran", "Gema", "Hugo"] as const;
const PAGES_CACHE = "ge-pages-v1";

test.describe.serial("the live console works offline after one online visit", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  let matchId = "";
  let otherMatchId = "";

  const matchUrl = (id: string, screen?: "alineacion" | "directo") => `/equipos/${teamId}/partidos/${id}${screen ? `/${screen}` : ""}`;

  /** Paths of the personal pages the worker keeps, read from the page's own Cache Storage view. */
  const cachedPaths = () =>
    page.evaluate(async (name) => {
      if (!(await caches.keys()).includes(name)) return [] as string[];
      const cache = await caches.open(name);
      return (await cache.keys()).map((request) => new URL(request.url).pathname);
    }, PAGES_CACHE);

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

    const ids: string[] = [];
    for (const [index, name] of SQUAD.entries()) {
      const player = await admin
        .from("players")
        .insert({ team_id: teamId, name, position: index === 0 ? "GK" : "MID", sort_order: index })
        .select("id")
        .single();
      expect(player.error).toBeNull();
      ids.push(player.data?.id as string);
    }

    const day = new Date().toISOString().slice(0, 10);
    const matches = await admin
      .from("matches")
      .insert(
        ["Visitado", "Sin visitar"].map((opponent) => ({
          team_id: teamId,
          opponent: `${opponent} ${stamp}`,
          is_home: true,
          kit_id: kitId,
          match_date: day,
          format: FORMAT_PRESETS.F7,
        })),
      )
      .select("id, opponent");
    expect(matches.error).toBeNull();
    matchId = matches.data?.find((row) => row.opponent === `Visitado ${stamp}`)?.id as string;
    otherMatchId = matches.data?.find((row) => row.opponent === `Sin visitar ${stamp}`)?.id as string;

    // A saved lineup (seven starters, one on the bench) so the console opens before kickoff.
    const lineup = { id: `lineup-${stamp}`, at: Date.now() - 60_000, type: "lineup-set", starters: ids.slice(0, 7), bench: ids.slice(7) };
    const stored = await admin
      .from("match_events")
      .insert({ match_id: matchId, team_id: teamId, event_id: lineup.id, sequence: 1, at: lineup.at, event: lineup });
    expect(stored.error).toBeNull();

    const context = await browser.newContext({ ...devices["Pixel 7"], baseURL, serviceWorkers: "allow" });
    page = await context.newPage();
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

  test("the production build registers the worker for the whole origin and keeps its offline page", async () => {
    const scope = await page.evaluate(async () => (await navigator.serviceWorker.ready).scope);
    expect(scope).toBe(new URL("/", page.url()).href);

    await expect
      .poll(() =>
        page.evaluate(async () => {
          const cache = await caches.open("ge-shell-v1");
          return (await cache.keys()).map((request) => new URL(request.url).pathname);
        }),
      )
      .toContain("/offline.html");
  });

  test("opening the match page online warms the live console and the lineup", async () => {
    // The worker controls pages loaded after it claimed the first one.
    await page.goto(matchUrl(matchId));
    await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null)).toBe(true);
    await page.reload();

    await expect.poll(cachedPaths, { timeout: 20_000 }).toEqual(expect.arrayContaining([matchUrl(matchId, "directo"), matchUrl(matchId, "alineacion")]));
  });

  test("offline, the live console and the lineup load from the snapshot", async () => {
    await page.context().setOffline(true);

    const directo = await page.goto(matchUrl(matchId, "directo"));
    expect(directo?.fromServiceWorker()).toBe(true);
    expect(await directo?.headerValue("x-ge-source")).toBe("cache");
    await expect(page.getByLabel("Tiempo de juego")).toBeVisible();
    await expect(page.getByRole("button", { name: "Empezar partido" })).toBeVisible();

    const reloaded = await page.reload();
    expect(reloaded?.fromServiceWorker()).toBe(true);
    await expect(page.getByLabel("Tiempo de juego")).toBeVisible();

    const alineacion = await page.goto(matchUrl(matchId, "alineacion"));
    expect(alineacion?.fromServiceWorker()).toBe(true);
    expect(await alineacion?.headerValue("x-ge-source")).toBe("cache");
    await expect(page.getByRole("heading", { level: 1, name: `Alineación · Visitado ${stamp}` })).toBeVisible();
  });

  test("offline, a page never opened shows the offline page", async () => {
    const response = await page.goto(matchUrl(otherMatchId, "directo"));
    expect(await response?.headerValue("x-ge-source")).toBe("offline");
    await expect(page.getByRole("heading", { level: 1, name: "Sin conexión" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reintentar" })).toBeVisible();
  });

  test("the admin area is never stored", async () => {
    await page.context().setOffline(false);
    await page.goto("/admin");
    await page.goto(matchUrl(matchId));
    const paths = await cachedPaths();
    expect(paths.length).toBeGreaterThan(0);
    expect(paths.filter((path) => path.startsWith("/admin"))).toEqual([]);
    expect(paths.filter((path) => path.startsWith("/entrar"))).toEqual([]);
  });

  test("logging out deletes the personal snapshots and the next visitor gets nothing from them", async () => {
    await page.goto("/equipos");
    await page.getByRole("button", { name: "Salir" }).click();
    await expect(page).toHaveURL(/\/entrar/);

    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("ge-pages-")))).toEqual([]);

    await page.context().setOffline(true);
    const response = await page.goto(matchUrl(matchId, "directo"));
    expect(await response?.headerValue("x-ge-source")).toBe("offline");
    await expect(page.getByRole("heading", { level: 1, name: "Sin conexión" })).toBeVisible();
    await page.context().setOffline(false);
  });
});
