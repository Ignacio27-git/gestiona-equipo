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

  test("offline, a whole match is recorded on the device and survives a reload (LC1, LC6, LC7)", async () => {
    // The page clock lets the test play both periods in seconds; it moves the instants the console stores.
    await page.clock.install({ time: new Date() });
    await page.goto(matchUrl(matchId, "directo"));
    await expect(page.getByLabel("Tiempo de juego")).toBeVisible();

    const pitch = (name: string) => page.locator('button[data-place="pitch"]', { hasText: name });
    const bench = (name: string) => page.locator('button[data-place="bench"]', { hasText: name });
    const endPeriod = async () => {
      await page.getByRole("button", { name: "Terminar periodo" }).click();
      await page.getByRole("button", { name: "Sí, terminar" }).click();
    };

    await page.getByRole("button", { name: "Empezar partido" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();

    await page.clock.fastForward("05:00");
    await pitch("Mario").click();
    await bench("Hugo").click();
    await page.getByRole("button", { name: "Cambio", exact: true }).click();
    await expect(pitch("Hugo")).toHaveCount(1);

    await page.getByRole("button", { name: "Gol nuestro" }).click();
    await page.getByRole("group", { name: "¿Quién ha marcado?" }).getByRole("button", { name: "Fran", exact: true }).click();
    await page.getByRole("button", { name: "Gol del rival" }).click();
    const score = page.getByRole("group", { name: "Marcador" });
    await expect(score).toContainText("1–1");

    await page.clock.fastForward("05:00");
    await endPeriod();
    await page.getByRole("button", { name: "Empezar periodo 2" }).click();
    await page.clock.fastForward("10:00");
    await endPeriod();
    await expect(page.getByText("Partido terminado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();

    const minutes = page.getByRole("table", { name: "Minutos de cada jugador" });
    const minutesBefore = await minutes.innerText();
    expect(minutesBefore).toContain("Hugo");

    // Reload with no network: the page comes from the snapshot and the match from the device.
    await page.reload();
    await expect(page.getByText("Partido terminado")).toBeVisible();
    await expect(score).toContainText("1–1");
    await expect.poll(() => minutes.innerText()).toBe(minutesBefore);
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    // The device kept the match in IndexedDB: the console shows neither the "nothing is saved" warning nor a failed save.
    await expect(page.getByText("Este dispositivo no guarda el partido")).toHaveCount(0);
    await expect(page.getByText("No se ha podido guardar")).toHaveCount(0);
  });

  test("back online nothing of the match has reached the server: only the lineup is stored (4.3 will push)", async () => {
    await page.context().setOffline(false);
    const stored = await adminClient(localEnv()).from("match_events").select("event_id, event").eq("match_id", matchId);
    expect(stored.error).toBeNull();
    expect(stored.data?.map((row) => (row.event as { type: string }).type)).toEqual(["lineup-set"]);
    await page.context().setOffline(true);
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
