import path from "node:path";

import { devices, expect, test, type Browser, type Locator, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";
import { expectClaimKept, serverClaim, syncedChip, waitForClaim } from "./support/claim";
import { localEventRows } from "./support/local-store";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it. Not
// tagged @smoke: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "match-corrections e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Correcciones ${stamp}`;
const COACH: Account = { email: `correcciones-${stamp}@club.test`, displayName: `E2E Correcciones ${stamp}`, password: "live-password-1" };

// Fictitious names, none a substring of another (the specs find magnets and buttons by their visible name).
const SQUAD = [
  { name: "Lucía", position: "GK", number: 1 },
  { name: "Mario", position: "DEF", number: 4 },
  { name: "Carmen", position: "DEF", number: 5 },
  { name: "Diego", position: "MID", number: 8 },
  { name: "Elena", position: "MID", number: 10 },
  { name: "Fran", position: "FWD", number: 9 },
  { name: "Gema", position: "FWD", number: 11 },
  { name: "Hugo", position: "DEF", number: 14 },
  { name: "Irene", position: "MID", number: 15 },
] as const;
const STARTERS = ["Lucía", "Mario", "Carmen", "Diego", "Elena", "Fran", "Gema"] as const;
const BENCH = ["Hugo", "Irene"] as const;
const GUEST = { name: "Pablo", shirt: 12 } as const;

const FORMAT = FORMAT_PRESETS.F7;
const MINUTE = 60_000;

const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
] as const;

// Screenshots are evidence (the Playwright MCP was unavailable): written only when asked, like live-match.spec.ts.
const EVIDENCE_DIR = path.join(__dirname, "..", "..", "docs", "design", "evidence");
async function shot(page: Page, name: string) {
  if (process.env.E2E_EVIDENCE) await page.screenshot({ path: path.join(EVIDENCE_DIR, `${name}.png`), fullPage: true });
}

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

/** No horizontal scroll and every visible button or link-button at least 44 x 44 px (MG6.1, R4.16). */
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
    // A label squeezed by a flex row spills out of its button (seen on «Anular» at 360px).
    const clipped = await targets.nth(i).evaluate((el) => {
      const text = el.querySelector("span") ?? el;
      const outer = el.getBoundingClientRect();
      const inner = text.getBoundingClientRect();
      return inner.left < outer.left - 0.5 || inner.right > outer.right + 0.5;
    });
    expect(clipped, `${label} "${name}" label stays inside its button`).toBe(false);
  }

  // The form fields are targets too: selects and the minute input (a radio is tapped through its 56px label).
  const fields = page.locator("select:visible, input[type=text]:visible");
  for (let i = 0; i < (await fields.count()); i++) {
    const box = await fields.nth(i).boundingBox();
    const name = (await fields.nth(i).getAttribute("id")) ?? `field ${i}`;
    expect(box!.height, `${label} ${name} height`).toBeGreaterThanOrEqual(44);
    expect(box!.x + box!.width, `${label} ${name} stays inside the viewport`).toBeLessThanOrEqual(widths.clientWidth);
  }
}

const pitchMagnet = (page: Page, name: string) => page.locator('button[data-place="pitch"]', { hasText: name });
const benchMagnet = (page: Page, name: string) => page.locator('button[data-place="bench"]', { hasText: name });
const scoreboard = (page: Page) => page.getByRole("group", { name: "Marcador" });
const picker = (page: Page) => page.getByRole("group", { name: "¿Quién ha marcado?" });
const avisos = (page: Page) => page.getByRole("heading", { level: 2, name: "Avisos" }).locator("..").getByRole("listitem");
const list = (page: Page) => page.getByRole("list", { name: "Goles y cambios" });
const subForm = (page: Page) => page.getByRole("group", { name: "Añadir cambio olvidado" });
const goalForm = (page: Page) => page.getByRole("group", { name: "Añadir gol olvidado" });

/** «Gol nuestro» then the scorer (one tap each). */
async function ourGoal(page: Page, scorer: string) {
  await page.getByRole("button", { name: "Gol nuestro" }).click();
  await expect(picker(page)).toBeVisible();
  await picker(page).getByRole("button", { name: new RegExp(scorer) }).click();
  await expect(picker(page)).toHaveCount(0);
}

async function fillWhen(form: Locator, period: string, minute: string) {
  await form.getByLabel("Periodo", { exact: true }).selectOption({ label: period });
  await form.getByLabel("Minuto", { exact: true }).fill(minute);
}

test.describe.serial("a coach corrects a match", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  let liveMatchId = "";
  let endedMatchId = "";
  const playerIds = new Map<string, string>();

  const matchUrl = (matchId: string) => `/equipos/${teamId}/partidos/${matchId}/directo`;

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

    const day = new Date().toISOString().slice(0, 10);
    const matches = await admin
      .from("matches")
      .insert(
        ["En juego", "Terminado"].map((opponent) => ({
          team_id: teamId,
          opponent: `${opponent} ${stamp}`,
          is_home: true,
          kit_id: kitId,
          match_date: day,
          format: FORMAT,
        })),
      )
      .select("id, opponent");
    expect(matches.error).toBeNull();
    const idOf = (opponent: string) => matches.data?.find((row) => row.opponent === `${opponent} ${stamp}`)?.id as string;
    liveMatchId = idOf("En juego");
    endedMatchId = idOf("Terminado");

    // Both matches are written straight to the log with their instants. Called up: nine players and one guest.
    const seed = async (matchId: string, events: readonly Record<string, unknown>[]) => {
      const guest = await admin.from("match_guests").insert({ team_id: teamId, match_id: matchId, name: GUEST.name, shirt_number: GUEST.shirt }).select("id").single();
      expect(guest.error).toBeNull();
      const bench = [...BENCH.map((name) => playerIds.get(name)), guest.data?.id as string];
      const rows = events.map((event, index) => {
        const stored = event.type === "lineup-set" ? { ...event, starters: STARTERS.map((name) => playerIds.get(name)), bench } : event;
        return { match_id: matchId, team_id: teamId, event_id: event.id as string, sequence: index + 1, at: event.at as number, event: stored };
      });
      const inserted = await admin.from("match_events").insert(rows);
      expect(inserted.error).toBeNull();
    };

    // En juego: 12:30 into the first period, the clock running.
    const kickoff = Date.now() - (12 * MINUTE + 30_000);
    await seed(liveMatchId, [
      { id: `lineup-${stamp}`, at: kickoff - MINUTE, type: "lineup-set" },
      { id: `start-${stamp}`, at: kickoff, type: "period-started" },
    ]);

    // Terminado: both periods played hours ago and the match ended, not archived.
    const start = Date.now() - 4 * 60 * MINUTE;
    const half = FORMAT.periodMinutes * MINUTE;
    await seed(endedMatchId, [
      { id: `e-lineup-${stamp}`, at: start - MINUTE, type: "lineup-set" },
      { id: `e-start-1-${stamp}`, at: start, type: "period-started" },
      { id: `e-end-1-${stamp}`, at: start + half, type: "period-ended" },
      { id: `e-start-2-${stamp}`, at: start + half + 5 * MINUTE, type: "period-started" },
      { id: `e-end-2-${stamp}`, at: start + 2 * half + 5 * MINUTE, type: "period-ended" },
    ]);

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

  test("live goals take one tap for the rival and a scorer for ours, with no confirm bar (MG1.1-MG1.5)", async () => {
    await page.goto(matchUrl(liveMatchId));
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect(scoreboard(page)).toContainText("0–0");

    await ourGoal(page, "Fran");
    await expect(scoreboard(page)).toContainText("1–0");

    await page.getByRole("button", { name: "Gol del rival" }).click();
    await expect(scoreboard(page)).toContainText("1–1");

    // The rival's own goal counts for us and names no scorer.
    await page.getByRole("button", { name: "Gol nuestro" }).click();
    await expect(picker(page).getByRole("group", { name: "En el campo" })).toBeVisible();
    await expect(picker(page).getByRole("group", { name: "Banquillo" })).toBeVisible();
    await expect(picker(page).getByRole("group", { name: "Invitados" })).toContainText(GUEST.name);
    await expect(page.getByLabel("Nombre del invitado")).toHaveCount(0);
    await picker(page).getByRole("button", { name: "Autogol del rival" }).click();
    await expect(scoreboard(page)).toContainText("2–1");
    await expect(list(page)).toContainText("Gol en propia puerta del rival");
    await expect(page.getByRole("group", { name: "Confirmar el cambio" })).toHaveCount(0);
  });

  test("a bench player scoring is stored and counted, and only warns in Avisos (MG1.4)", async () => {
    await ourGoal(page, "Hugo");
    await expect(scoreboard(page)).toContainText("3–1");
    await expect(avisos(page).filter({ hasText: "El autor del gol no estaba en el campo." })).toHaveCount(1);
  });

  test("a forgotten substitution previews its warning in the confirm bar, and cancelling appends nothing (MC7.1, MC7.3)", async () => {
    await page.getByRole("button", { name: "Añadir cambio olvidado" }).click();
    await expect(page.getByRole("button", { name: "Añadir cambio olvidado" })).toHaveAttribute("aria-pressed", "true");

    const form = subForm(page);
    // Irene never played: she is not on the field at minute 3, so the preview warns and the confirm stays enabled.
    await form.getByLabel("Sale", { exact: true }).selectOption({ label: "Irene" });
    await form.getByLabel("Entra", { exact: true }).selectOption({ label: "Mario" });
    await fillWhen(form, "Periodo 1", "3");
    const bar = form.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar).toContainText("Sale Irene");
    await expect(bar).toContainText("Entra Mario");
    await expect(bar).toContainText("Periodo 1, minuto 3");
    await expect(bar.getByRole("status")).toContainText("El jugador que sale no estaba en el campo.");
    await expect(bar.getByRole("button", { name: "Cambio" })).toBeEnabled();

    await bar.getByRole("button", { name: "Cancelar" }).click();
    await expect(form).toHaveCount(0);
    await expect(list(page)).not.toContainText("Cambio añadido");
    await expect(avisos(page).filter({ hasText: "El jugador que sale no estaba en el campo." })).toHaveCount(0);
  });

  test("a forgotten substitution is placed on played time and also clears the warning of a later goal (MC2, AD2)", async () => {
    await page.getByRole("button", { name: "Añadir cambio olvidado" }).click();
    const form = subForm(page);
    await form.getByLabel("Sale", { exact: true }).selectOption({ label: "Elena" });
    await form.getByLabel("Entra", { exact: true }).selectOption({ label: "Hugo" });
    await fillWhen(form, "Periodo 1", "5");
    const bar = form.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar.getByRole("status")).toHaveCount(0);
    await bar.getByRole("button", { name: "Cambio" }).click();

    await expect(list(page)).toContainText("Cambio añadido: sale Elena, entra Hugo · Periodo 1, minuto 5");
    await expect(pitchMagnet(page, "Hugo")).toHaveCount(1);
    await expect(benchMagnet(page, "Elena")).toHaveCount(1);
    // Hugo is on the field since minute 5, so his earlier goal no longer warns.
    await expect(avisos(page).filter({ hasText: "El autor del gol no estaba en el campo." })).toHaveCount(0);
  });

  test("Anular removes a goal from the score and Recuperar brings it back (MC6, MC8.1)", async () => {
    const goal = list(page).getByRole("listitem").filter({ hasText: "Gol de Fran" });
    await goal.getByRole("button", { name: "Anular: Gol de Fran" }).click();
    await expect(scoreboard(page)).toContainText("2–1");
    await expect(goal).toContainText("Anulado");
    await expect(goal.getByRole("button", { name: "Anular" })).toHaveCount(0);

    await goal.getByRole("button", { name: /^Recuperar/ }).click();
    await expect(scoreboard(page)).toContainText("3–1");
    await expect(goal).not.toContainText("Anulado");
  });

  test("a reload keeps every correction, rebuilt from the stored events (MC9)", async () => {
    // The console updates at once and saves behind it, on the device (D-49): wait until all nine events (lineup, kickoff,
    // four goals, one late substitution, a void and its restore) are in the browser's store, then reload.
    await expect.poll(async () => (await localEventRows(page, liveMatchId)).length).toBe(9);
    await page.reload();
    await waitForClaim(page);
    await expect(scoreboard(page)).toContainText("3–1");
    await expect(list(page)).toContainText("Cambio añadido: sale Elena, entra Hugo");
    await expect(pitchMagnet(page, "Hugo")).toHaveCount(1);
  });

  test("after the end the clock controls stay disabled while goals and corrections stay enabled (LM3.2)", async () => {
    await page.goto(matchUrl(endedMatchId));
    await waitForClaim(page);
    await expect(page.getByText("Partido terminado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Terminar periodo" })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^Empezar periodo/ })).toHaveCount(0);

    // A live substitution is no longer possible: tapping the magnets prepares nothing.
    await pitchMagnet(page, "Mario").click();
    await benchMagnet(page, "Hugo").click();
    await expect(page.getByRole("group", { name: "Confirmar el cambio" })).toHaveCount(0);

    await expect(page.getByRole("button", { name: "Gol nuestro" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Gol del rival" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Añadir cambio olvidado" })).toBeEnabled();
    await expect(page.getByRole("button", { name: "Añadir gol olvidado" })).toBeEnabled();
  });

  test("a late goal after the end is placed at its minute: no clock warning and the scorer is on the field then (MG7.1, MG7.2)", async () => {
    await page.getByRole("button", { name: "Añadir gol olvidado" }).click();
    const form = goalForm(page);
    await expect(form.getByRole("radio", { name: "Gol nuestro" })).toBeChecked();
    await form.getByRole("group", { name: "¿Quién ha marcado?" }).getByRole("button", { name: /Fran/ }).click();
    await fillWhen(form, "Periodo 1", "7");

    const bar = form.getByRole("group", { name: "Confirmar el gol" });
    await expect(bar).toContainText("Gol de Fran");
    await expect(bar).toContainText("Periodo 1, minuto 7");
    await expect(bar.getByRole("status")).toHaveCount(0);
    await bar.getByRole("button", { name: "Añadir gol" }).click();

    await expect(scoreboard(page)).toContainText("1–0");
    await expect(list(page)).toContainText("Gol de Fran · Periodo 1, minuto 7");
    await expect(avisos(page).filter({ hasText: "reloj parado" })).toHaveCount(0);
    await expectClaimKept(page);
  });

  test("a late goal by a player who was on the bench at that minute warns but still counts, and a rival goal counts too (MG7.3)", async () => {
    await page.getByRole("button", { name: "Añadir gol olvidado" }).click();
    const form = goalForm(page);
    await form.getByRole("group", { name: "¿Quién ha marcado?" }).getByRole("button", { name: /Hugo/ }).click();
    await fillWhen(form, "Periodo 2", "12");
    const bar = form.getByRole("group", { name: "Confirmar el gol" });
    await expect(bar.getByRole("status")).toContainText("El autor del gol no estaba en el campo.");
    await bar.getByRole("button", { name: "Añadir gol" }).click();
    await expect(scoreboard(page)).toContainText("2–0");
    await expect(avisos(page).filter({ hasText: "El autor del gol no estaba en el campo." })).toHaveCount(1);
    await expectClaimKept(page);

    await page.getByRole("button", { name: "Añadir gol olvidado" }).click();
    await form.getByRole("radio", { name: "Gol del rival" }).check();
    await fillWhen(form, "Periodo 2", "20");
    await form.getByRole("group", { name: "Confirmar el gol" }).getByRole("button", { name: "Añadir gol" }).click();
    await expect(scoreboard(page)).toContainText("2–1");
    await expectClaimKept(page);
  });

  test("a forgotten substitution after the end recomputes the minutes (MC2.3)", async () => {
    const hugoRow = page.getByRole("table", { name: "Minutos de cada jugador" }).getByRole("row").filter({ hasText: "Hugo" });
    const before = await hugoRow.innerText();

    await page.getByRole("button", { name: "Añadir cambio olvidado" }).click();
    const form = subForm(page);
    await form.getByLabel("Sale", { exact: true }).selectOption({ label: "Mario" });
    await form.getByLabel("Entra", { exact: true }).selectOption({ label: "Hugo" });
    await fillWhen(form, "Periodo 2", "11");
    const bar = form.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar.getByRole("status")).toHaveCount(0);
    await bar.getByRole("button", { name: "Cambio" }).click();

    await expect(list(page)).toContainText("Cambio añadido: sale Mario, entra Hugo · Periodo 2, minuto 11");
    await expect.poll(() => hugoRow.innerText()).not.toBe(before);
    // Hugo was never on the field before: the late change credits him the 20 minutes left of the second period.
    await expect(hugoRow).toContainText("20");
    await expectClaimKept(page);
  });

  test("a minute beyond the played time is clamped and warned, never blocked (MC3.1)", async () => {
    await page.getByRole("button", { name: "Añadir cambio olvidado" }).click();
    const form = subForm(page);
    await form.getByLabel("Sale", { exact: true }).selectOption({ label: "Gema" });
    await form.getByLabel("Entra", { exact: true }).selectOption({ label: "Irene" });
    await fillWhen(form, "Periodo 1", "45");
    const bar = form.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar.getByRole("status")).toContainText("es posterior al final de lo jugado");
    await bar.getByRole("button", { name: "Cambio" }).click();
    await expect(avisos(page).filter({ hasText: "es posterior al final de lo jugado" })).toHaveCount(1);
    await expectClaimKept(page);
  });

  test("Anular and Recuperar work after the end too (LM3, MC6)", async () => {
    const sub = list(page).getByRole("listitem").filter({ hasText: "sale Mario, entra Hugo" });
    await sub.getByRole("button", { name: /^Anular/ }).click();
    await expect(sub).toContainText("Anulado");
    await expectClaimKept(page);
    await sub.getByRole("button", { name: /^Recuperar/ }).click();
    await expect(sub).not.toContainText("Anulado");
    await expectClaimKept(page);

    const goal = list(page).getByRole("listitem").filter({ hasText: "Gol de Hugo" });
    await goal.getByRole("button", { name: /^Anular/ }).click();
    await expect(scoreboard(page)).toContainText("1–1");
    await expect(avisos(page).filter({ hasText: "El autor del gol no estaba en el campo." })).toHaveCount(0);
  });

  test("several corrections in a row upload under the same claim, and leaving the console releases it (S49.2, S49.3, S53.4, S49)", async () => {
    await page.goto(matchUrl(endedMatchId));
    await waitForClaim(page);
    await expect(page.getByText("Partido terminado")).toBeVisible();
    const epoch = (await serverClaim(endedMatchId)).recording_epoch;
    const storedCount = async (matchId: string) => {
      const rows = await adminClient(localEnv()).from("match_events").select("event_id").eq("match_id", matchId);
      expect(rows.error).toBeNull();
      return rows.data?.length ?? 0;
    };
    // Earlier corrections of this match may still be uploading after the reload: start counting once nothing is pending.
    await expect.poll(async () => (await localEventRows(page, endedMatchId)).filter((row) => row.syncState === "pending").length).toBe(0);
    const before = await storedCount(endedMatchId);

    for (const [index, minute] of ["3", "9", "14"].entries()) {
      await page.getByRole("button", { name: "Añadir gol olvidado" }).click();
      const form = goalForm(page);
      await form.getByRole("radio", { name: "Gol del rival" }).check();
      await fillWhen(form, "Periodo 1", minute);
      await form.getByRole("group", { name: "Confirmar el gol" }).getByRole("button", { name: "Añadir gol" }).click();
      await expect(syncedChip(page)).toBeVisible();
      // No reopening between corrections: the claim is the same one, on the device and on the server.
      await expectClaimKept(page);
      expect(await serverClaim(endedMatchId)).toMatchObject({ recording_epoch: epoch });
      expect((await serverClaim(endedMatchId)).recording_device_id).not.toBeNull();
      await expect.poll(() => storedCount(endedMatchId)).toBe(before + index + 1);
    }

    // Leaving the console through the app (unmount) releases the claim: no holder, same epoch (MRC-7).
    await page.getByRole("link", { name: "Volver a los partidos" }).click();
    await expect(page).toHaveURL(/\/partidos$/);
    await expect.poll(() => serverClaim(endedMatchId)).toEqual({ recording_device_id: null, recording_epoch: epoch });
  });

  for (const size of SIZES) {
    test(`the corrections fit ${size.width}px with no horizontal scroll and 44px targets (MG6.1, R4.16)`, async () => {
      await page.emulateMedia({ colorScheme: "light" });
      await page.setViewportSize(size);
      await page.goto(matchUrl(endedMatchId));
      await waitForClaim(page);
      await expect(page.getByText("Partido terminado")).toBeVisible();
      await expectLayout(page, `ended console ${size.width}`);
      await shot(page, `corrections-list-${size.width}-light`);

      await page.getByRole("button", { name: "Gol nuestro" }).click();
      await expect(picker(page)).toBeVisible();
      await expectLayout(page, `scorer picker ${size.width}`);
      await shot(page, `corrections-picker-${size.width}-light`);
      await picker(page).getByRole("button", { name: "Cancelar" }).click();

      await page.getByRole("button", { name: "Añadir cambio olvidado" }).click();
      const sub = subForm(page);
      await sub.getByLabel("Sale", { exact: true }).selectOption({ label: "Carmen" });
      await sub.getByLabel("Entra", { exact: true }).selectOption({ label: "Irene" });
      await fillWhen(sub, "Periodo 1", "9");
      await expect(sub.getByRole("group", { name: "Confirmar el cambio" })).toBeVisible();
      await expectLayout(page, `late substitution form ${size.width}`);
      await shot(page, `corrections-late-substitution-${size.width}-light`);

      await page.getByRole("button", { name: "Añadir gol olvidado" }).click();
      const goal = goalForm(page);
      await goal.getByRole("group", { name: "¿Quién ha marcado?" }).getByRole("button", { name: /Hugo/ }).click();
      await fillWhen(goal, "Periodo 1", "4");
      await expect(goal.getByRole("group", { name: "Confirmar el gol" })).toBeVisible();
      await expectLayout(page, `late goal form ${size.width}`);
      await shot(page, `corrections-late-goal-${size.width}-light`);
    });
  }

  test("the live console with a long corrections list fits 360px in the dark theme", async () => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(matchUrl(liveMatchId));
    await waitForClaim(page);
    await expect(list(page).getByRole("listitem").first()).toBeVisible();
    await expectLayout(page, "live console corrections 360 dark");
    await shot(page, "corrections-list-360-dark");
  });
});
