import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { claimGate, expectClaimKept, serverClaim, syncedChip, waitForClaim } from "./support/claim";
import { resolveE2eTarget } from "./support/e2e-target";
import { localEventRows } from "./support/local-store";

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
    // A device that never claimed the match shows it read-only until it is online once (PD-2, S38).
    await expect(claimGate(page)).toHaveAttribute("data-claim", "read-only");
    await expect(page.getByText("Conéctate una vez para reservar este partido en este dispositivo")).toBeVisible();
    await expect(page.getByRole("button", { name: "Empezar partido" })).toBeDisabled();

    const reloaded = await page.reload();
    expect(reloaded?.fromServiceWorker()).toBe(true);
    await expect(page.getByLabel("Tiempo de juego")).toBeVisible();

    const alineacion = await page.goto(matchUrl(matchId, "alineacion"));
    expect(alineacion?.fromServiceWorker()).toBe(true);
    expect(await alineacion?.headerValue("x-ge-source")).toBe("cache");
    await expect(page.getByRole("heading", { level: 1, name: `Alineación · Visitado ${stamp}` })).toBeVisible();
  });

  test("offline, a whole match is recorded on the device and survives a reload (LC1, LC6, LC7)", async () => {
    // The match is claimed online once (the console opens read-only without a claim); after that it records offline (S39).
    await page.context().setOffline(false);
    // The page clock lets the test play both periods in seconds; it moves the instants the console stores.
    await page.clock.install({ time: new Date() });
    await page.goto(matchUrl(matchId, "directo"));
    await expect(page.getByLabel("Tiempo de juego")).toBeVisible();
    await waitForClaim(page);
    await page.context().setOffline(true);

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
    await waitForClaim(page);
    await expect(page.getByText("Partido terminado")).toBeVisible();
    await expect(score).toContainText("1–1");
    await expect.poll(() => minutes.innerText()).toBe(minutesBefore);
    await expect(page.getByRole("button", { name: "Descargar PDF" })).toBeEnabled();
    // The device kept the match in IndexedDB: the console shows neither the "nothing is saved" warning nor a failed save.
    await expect(page.getByText("Este dispositivo no guarda el partido")).toHaveCount(0);
    await expect(page.getByText("No se ha podido guardar")).toHaveCount(0);
  });

  test("back online the device uploads the whole match, reaches synced and releases the match (S67, ES-9)", async () => {
    const local = await localEventRows(page, matchId);
    expect(local.length).toBeGreaterThan(5);
    expect(local.filter((row) => row.syncState === "pending").length).toBeGreaterThan(0);
    // Offline, only the lineup the server already had is stored.
    const before = await adminClient(localEnv()).from("match_events").select("event_id").eq("match_id", matchId);
    expect(before.error).toBeNull();
    expect(before.data).toHaveLength(1);

    await page.context().setOffline(false);
    await expect(syncedChip(page)).toBeVisible({ timeout: 30_000 });

    const stored = await adminClient(localEnv()).from("match_events").select("event_id, sequence, event").eq("match_id", matchId).order("sequence");
    expect(stored.error).toBeNull();
    // The server holds every event once, in the order of the device (the server assigned the sequences).
    expect(stored.data?.map((row) => row.event_id)).toEqual(local.map((row) => row.eventId));
    expect(stored.data?.map((row) => row.sequence)).toEqual(stored.data?.map((_, index) => index + 1));
    expect((await localEventRows(page, matchId)).every((row) => row.syncState === "synced")).toBe(true);

    // The match is over and uploaded, but the console is still open: the claim is kept (PD-8, S49.3, S53.4).
    const match = await serverClaim(matchId);
    expect(match.recording_device_id).not.toBeNull();
    expect(match.recording_epoch).toBe(1);
    await expectClaimKept(page);
    await expect(claimGate(page)).toHaveAttribute("data-claim", "held");
  });

  test("closing the page on a synced ended match attempts the release with a beacon and never blocks the navigation (S49.5, S71.1)", async () => {
    await page.context().setOffline(false);
    // The console works out whether leaving releases right after the last upload settles; give it a moment.
    await page.waitForTimeout(500);
    // Record what the page hands to sendBeacon (kept in sessionStorage, which survives the navigation) and still send it.
    await page.evaluate(() => {
      const original = navigator.sendBeacon.bind(navigator);
      navigator.sendBeacon = (url, data) => {
        sessionStorage.setItem("e2e-beacon", JSON.stringify({ url: String(url), type: data instanceof Blob ? data.type : null }));
        return original(url, data);
      };
    });
    const started = Date.now();
    await page.goto(matchUrl(matchId));
    expect(Date.now() - started).toBeLessThan(10_000);
    const beacon = await page.evaluate(() => sessionStorage.getItem("e2e-beacon"));
    expect(JSON.parse(beacon ?? "null")).toEqual({ url: `${matchUrl(matchId, "directo")}/release`, type: "application/json" });
    // Whether the browser delivers a beacon after unload is up to it (S49.6: a lost release leaves the claim with this
    // device until it reopens and leaves again, or by takeover); the delivery to the server is covered by the
    // match-corrections e2e, which leaves through the app, and by the route handler tests.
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

    // Nothing was waiting to upload, so signing in again clears the device's copy of the match (PD-6, S26.1).
    await expect.poll(async () => (await localEventRows(page, matchId)).length).toBe(0);
    await expect.poll(() => page.evaluate(async () => (await caches.keys()).filter((name) => name.startsWith("ge-pages-")))).toEqual([]);

    await page.context().setOffline(true);
    const response = await page.goto(matchUrl(matchId, "directo"));
    expect(await response?.headerValue("x-ge-source")).toBe("offline");
    await expect(page.getByRole("heading", { level: 1, name: "Sin conexión" })).toBeVisible();
    await page.context().setOffline(false);
  });
});

// The two devices below are two browser contexts: each has its own IndexedDB, hence its own device id (MRC-1).
test.describe.serial("the device uploads what it recorded, one device per match", () => {
  const SYNC_COACH: Account = { email: `sync-${stamp}@club.test`, displayName: `E2E Sync ${stamp}`, password: "sync-password-1" };
  const SYNC_TEAM = `E2E Sync ${stamp}`;
  let coachId = "";
  let teamId = "";
  let cutMatchId = "";
  let relayMatchId = "";
  let baseURL = "";

  const directo = (matchId: string) => `/equipos/${teamId}/partidos/${matchId}/directo`;

  async function newDevice(browser: Browser): Promise<Page> {
    const context = await browser.newContext({ ...devices["Pixel 7"], baseURL });
    const device = await context.newPage();
    await device.goto("/entrar");
    await device.getByLabel("Correo").fill(SYNC_COACH.email);
    await device.getByLabel("Contraseña").fill(SYNC_COACH.password);
    await device.getByRole("button", { name: "Entrar" }).click();
    await expect(device).toHaveURL(/\/equipos$/);
    return device;
  }

  const storedTypes = async (matchId: string) => {
    const rows = await adminClient(localEnv()).from("match_events").select("event").eq("match_id", matchId).order("sequence");
    expect(rows.error).toBeNull();
    return rows.data?.map((row) => (row.event as { type: string }).type);
  };

  test.beforeAll(async ({}, testInfo) => {
    baseURL = testInfo.project.use.baseURL as string;
    const admin = adminClient(localEnv());
    coachId = await ensureCoach(admin, SYNC_COACH);

    const team = await admin.from("teams").insert({ name: SYNC_TEAM, format: FORMAT_PRESETS.F7 }).select("id").single();
    expect(team.error).toBeNull();
    teamId = team.data?.id as string;
    const kit = await admin.from("kits").insert({ team_id: teamId, name: "Home" }).select("id").single();
    expect(kit.error).toBeNull();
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
        ["Corte", "Relevo"].map((opponent) => ({
          team_id: teamId,
          opponent: `${opponent} ${stamp}`,
          is_home: true,
          kit_id: kit.data?.id as string,
          match_date: day,
          format: FORMAT_PRESETS.F7,
        })),
      )
      .select("id, opponent");
    expect(matches.error).toBeNull();
    cutMatchId = matches.data?.find((row) => row.opponent === `Corte ${stamp}`)?.id as string;
    relayMatchId = matches.data?.find((row) => row.opponent === `Relevo ${stamp}`)?.id as string;

    for (const id of [cutMatchId, relayMatchId]) {
      const lineup = { id: `lineup-${id}`, at: Date.now() - 60_000, type: "lineup-set", starters: ids.slice(0, 7), bench: ids.slice(7) };
      const stored = await admin.from("match_events").insert({ match_id: id, team_id: teamId, event_id: lineup.id, sequence: 1, at: lineup.at, event: lineup });
      expect(stored.error).toBeNull();
    }
  });

  test.afterAll(async () => {
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.from("teams").delete().eq("name", SYNC_TEAM);
  });

  test("a connection cut in the middle of a send is retried and stores the event once (S3, S15)", async ({ browser }) => {
    const device = await newDevice(browser);
    await device.goto(directo(cutMatchId));
    await waitForClaim(device);

    // The first upload reaches the server and its answer is lost on the way back: the device cannot know it arrived.
    let cuts = 0;
    await device.route("**/directo", async (route) => {
      if (route.request().method() === "POST" && route.request().postData()?.includes("period-started") && cuts === 0) {
        cuts += 1;
        await route.fetch();
        await route.abort();
        return;
      }
      await route.continue();
    });
    await device.getByRole("button", { name: "Empezar partido" }).click();
    await expect(device.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect(device.getByText("1 evento sin subir")).toBeVisible();

    // The retry (backoff 2 s) finds the event stored and only confirms it.
    await expect(syncedChip(device)).toBeVisible({ timeout: 30_000 });
    expect(cuts).toBe(1);
    expect(await storedTypes(cutMatchId)).toEqual(["lineup-set", "period-started"]);
    await device.context().close();
  });

  test("a second device takes over: it sees the running match, and the first one keeps what it did not upload as orphans (S40-S45, S48)", async ({ browser }) => {
    const first = await newDevice(browser);
    await first.goto(directo(relayMatchId));
    await waitForClaim(first);

    // The second device opens the match while the first holds it: read-only, with the takeover offered.
    const second = await newDevice(browser);
    await second.goto(directo(relayMatchId));
    await expect(claimGate(second)).toHaveAttribute("data-claim", "held-by-other");
    await expect(second.getByRole("button", { name: "Empezar partido" })).toBeDisabled();

    // The first device starts the match (uploaded), then loses the connection and pauses the clock: one pending event.
    await first.getByRole("button", { name: "Empezar partido" }).click();
    await expect.poll(() => storedTypes(relayMatchId), { timeout: 30_000 }).toEqual(["lineup-set", "period-started"]);
    await expect(syncedChip(first)).toBeVisible();
    await first.context().setOffline(true);
    await first.getByRole("button", { name: "Pausar el reloj" }).click();
    await expect(first.getByText("Sin conexión · 1 evento sin subir")).toBeVisible();

    // The takeover says what the second device knew when it opened: the holder had uploaded nothing yet (S40.1). Taking
    // over adopts the server log it had not seen (the kickoff the first device uploaded since).
    await second.getByRole("button", { name: "Tomar el relevo" }).click();
    await expect(second.getByRole("dialog", { name: "Tomar el relevo del partido" })).toContainText("no ha subido nada desde que reservó el partido");
    await second.getByRole("button", { name: "Sí, tomar el relevo" }).click();
    await waitForClaim(second);
    await expect(second.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();

    // The first device comes back: its pending event is refused, kept as an orphan, and no retry is offered.
    await first.context().setOffline(false);
    await expect(first.getByText("Error: otro dispositivo lleva el partido")).toBeVisible({ timeout: 30_000 });
    await expect(first.getByRole("heading", { level: 2, name: "Eventos no subidos (1)" })).toBeVisible();
    await expect(first.getByRole("button", { name: "Reintentar" })).toHaveCount(0);
    expect(await storedTypes(relayMatchId)).toEqual(["lineup-set", "period-started"]);

    await first.context().close();
    await second.context().close();
  });
});
