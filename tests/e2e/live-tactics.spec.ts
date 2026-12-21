import { devices, expect, test, type Browser, type Locator, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";
import { waitForClaim } from "./support/claim";
import { localEventRows } from "./support/local-store";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it. Not
// tagged @smoke: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "live-tactics e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Tactica ${stamp}`;
const COACH: Account = { email: `tactica-${stamp}@club.test`, displayName: `E2E Tactica ${stamp}`, password: "live-password-1" };

// Fictitious names, none a substring of another (the specs find magnets by their visible name).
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

// The default F7 formation (3-2-1) with the slot each starter stands in.
const FORMATION_ID = "f7-3-2-1";
const SLOT_OF = { Lucía: "gk", Mario: "def-1", Carmen: "def-2", Diego: "def-3", Elena: "mid-1", Fran: "mid-2", Gema: "fwd-1" } as const;
const STARTERS = Object.keys(SLOT_OF) as (keyof typeof SLOT_OF)[];
const MINUTE = 60_000;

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

const pitchMagnet = (page: Page, name: string) => page.locator('button[data-place="pitch"]', { hasText: name });
const benchMagnet = (page: Page, name: string) => page.locator('button[data-place="bench"]', { hasText: name });
/** A slot of the console pitch. */
const slotOn = (page: Page, slotId: string) => page.locator(`li[data-slot="${slotId}"]`);
const freeSlots = (page: Page) => page.locator("[data-free-slot]");
const formationSelect = (page: Page) => page.getByLabel("Formación", { exact: true });
const corrections = (page: Page) => page.getByRole("list", { name: "Goles y cambios" });
const swapBar = (page: Page) => page.getByRole("group", { name: "Confirmar el intercambio" });
const formationBar = (page: Page) => page.getByRole("group", { name: "Confirmar el cambio de formación" });
const substitutionBar = (page: Page) => page.getByRole("group", { name: "Confirmar el cambio" });
const announcement = (page: Page) => page.locator('p[aria-live="polite"]');
const scoreboard = (page: Page) => page.getByRole("group", { name: "Marcador" });
const minutesTable = (page: Page) => page.getByRole("table", { name: "Minutos de cada jugador" });

/** What a tactical event must never change: the minutes table and the score, as rendered. */
async function snapshot(page: Page, scoreboardLocator: Locator = scoreboard(page)) {
  return { minutes: await minutesTable(page).innerText(), score: await scoreboardLocator.innerText() };
}

test.describe.serial("a coach changes tactics during a live match", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  let pausedMatchId = "";
  let freeMatchId = "";
  let preMatchId = "";
  const playerIds = new Map<string, string>();

  /** The console shows a new event before the device has stored it: wait until it is in the browser's store before a reload (D-49). */
  const expectStored = (matchId: string, type: string) =>
    expect.poll(async () => (await localEventRows(page, matchId)).filter((row) => row.event.type === type).length).toBeGreaterThan(0);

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
        ["Pausado", "Libre", "Previo"].map((opponent) => ({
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
    const idOf = (opponent: string) => matches.data?.find((row) => row.opponent === `${opponent} ${stamp}`)?.id as string;
    pausedMatchId = idOf("Pausado");
    freeMatchId = idOf("Libre");
    preMatchId = idOf("Previo");

    const id = (name: string) => playerIds.get(name) as string;
    const lineup = (key: string, at: number, starters: readonly (keyof typeof SLOT_OF)[], bench: readonly string[]) => ({
      id: `${key}-lineup-${stamp}`,
      at,
      type: "lineup-set",
      starters: starters.map(id),
      bench: bench.map(id),
      formationId: FORMATION_ID,
      slots: starters.map((name) => ({ slotId: SLOT_OF[name], playerId: id(name) })),
    });
    const seed = async (matchId: string, events: readonly Record<string, unknown>[]) => {
      const rows = events.map((event, index) => ({ match_id: matchId, team_id: teamId, event_id: event.id as string, sequence: index + 1, at: event.at as number, event }));
      const inserted = await admin.from("match_events").insert(rows);
      expect(inserted.error).toBeNull();
    };

    // Pausado: kicked off 15 minutes ago, paused after 5 minutes (so the minutes never move) with a goal by Fran.
    const kickoff = Date.now() - 15 * MINUTE;
    await seed(pausedMatchId, [
      lineup("p", kickoff - MINUTE, STARTERS, ["Hugo", "Irene"]),
      { id: `p-start-${stamp}`, at: kickoff, type: "period-started" },
      { id: `p-goal-${stamp}`, at: kickoff + 2 * MINUTE, type: "goal-scored", scorer: id("Fran") },
      { id: `p-pause-${stamp}`, at: kickoff + 5 * MINUTE, type: "clock-paused" },
    ]);

    // Libre: the same, with six starters (Gema on the bench) so the forward slot is free.
    await seed(freeMatchId, [
      lineup("f", kickoff - MINUTE, STARTERS.filter((name) => name !== "Gema"), ["Gema", "Hugo", "Irene"]),
      { id: `f-start-${stamp}`, at: kickoff, type: "period-started" },
      { id: `f-pause-${stamp}`, at: kickoff + 5 * MINUTE, type: "clock-paused" },
    ]);

    // Previo: a saved lineup with a formation and nothing else (no kickoff).
    await seed(preMatchId, [lineup("b", Date.now() - MINUTE, STARTERS, ["Hugo", "Irene"])]);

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

  let baseline: Awaited<ReturnType<typeof snapshot>>;

  test("the paused console shows the stored layout on the pitch (S28)", async () => {
    await page.goto(matchUrl(pausedMatchId));
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeVisible();
    await expect(formationSelect(page)).toHaveValue(FORMATION_ID);
    for (const [name, slot] of Object.entries(SLOT_OF)) await expect(slotOn(page, slot)).toContainText(name);
    await expect(freeSlots(page)).toHaveCount(0);
    baseline = await snapshot(page);
    expect(baseline.score).toContain("1");
  });

  test("two taps on the pitch prepare a swap that can be confirmed, and the swap is not a substitution (S31)", async () => {
    await pitchMagnet(page, "Mario").click();
    await expect(pitchMagnet(page, "Mario")).toHaveAttribute("aria-pressed", "true");
    await pitchMagnet(page, "Diego").click();
    await expect(swapBar(page)).toContainText("Mario");
    await expect(swapBar(page)).toContainText("Diego");
    await expect(substitutionBar(page)).toHaveCount(0);

    // Cancelling records nothing.
    await swapBar(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(swapBar(page)).toHaveCount(0);
    await expect(slotOn(page, "def-1")).toContainText("Mario");

    await pitchMagnet(page, "Mario").click();
    await pitchMagnet(page, "Diego").click();
    await swapBar(page).getByRole("button", { name: "Intercambiar" }).click();
    await expect(slotOn(page, "def-1")).toContainText("Diego");
    await expect(slotOn(page, "def-3")).toContainText("Mario");
    await expect(announcement(page)).toHaveText("Intercambio hecho: Mario ↔ Diego.");
    await expect(corrections(page)).toContainText("Intercambio: Mario ↔ Diego");
    // Nobody left the pitch and nobody entered it.
    await expect(benchMagnet(page, "Hugo")).toHaveCount(1);
    await expect(benchMagnet(page, "Irene")).toHaveCount(1);
  });

  test("a drag from one pitch player to another swaps them directly, goalkeeper included (S32, S8)", async () => {
    await pitchMagnet(page, "Carmen").dragTo(pitchMagnet(page, "Elena"));
    await expect(swapBar(page)).toHaveCount(0);
    await expect(slotOn(page, "def-2")).toContainText("Elena");
    await expect(slotOn(page, "mid-1")).toContainText("Carmen");
    await expect(corrections(page)).toContainText("Intercambio: Carmen ↔ Elena");

    await pitchMagnet(page, "Lucía").dragTo(pitchMagnet(page, "Gema"));
    await expect(slotOn(page, "gk")).toContainText("Gema");
    await expect(slotOn(page, "fwd-1")).toContainText("Lucía");
  });

  test("tactical events leave the minutes table and the score as they were (S12)", async () => {
    expect(await snapshot(page)).toEqual(baseline);
    // No warning came out of any of it, and the live feed holds none of these events.
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toHaveCount(0);
  });

  test("a formation change previews on the pitch, cancels without recording and confirms by name (S35, S36, S37)", async () => {
    // Only the formations of a seven-a-side team are offered.
    const names = await formationSelect(page).locator("option").allInnerTexts();
    expect(names).toContain("3-2-1");
    expect(names).toContain("2-3-1");
    expect(names.every((name) => name.split("-").reduce((sum, part) => sum + Number(part), 0) === 6)).toBe(true);

    await formationSelect(page).selectOption({ label: "2-3-1" });
    await expect(formationBar(page)).toContainText("2-3-1");
    await expect(formationBar(page)).toContainText("Aún no se ha guardado nada");
    await formationBar(page).getByRole("button", { name: "Cancelar" }).click();
    await expect(formationBar(page)).toHaveCount(0);
    await expect(formationSelect(page)).toHaveValue(FORMATION_ID);
    await expect(corrections(page)).not.toContainText("Formación:");

    await formationSelect(page).selectOption({ label: "2-3-1" });
    await formationBar(page).getByRole("button", { name: "Cambiar a 2-3-1" }).click();
    await expect(formationBar(page)).toHaveCount(0);
    await expect(formationSelect(page)).toHaveValue("f7-2-3-1");
    await expect(announcement(page)).toHaveText("Formación cambiada a 2-3-1.");
    await expect(corrections(page)).toContainText("Formación: 2-3-1");
    await expect(page.locator("li[data-slot] .magnet")).toHaveCount(7);
    expect(await snapshot(page)).toEqual(baseline);
  });

  test("voiding the formation and the swaps restores the earlier layout step by step (S24, S25, S26)", async () => {
    await corrections(page).getByRole("button", { name: /^Anular: Formación: 2-3-1/ }).click();
    await expect(formationSelect(page)).toHaveValue(FORMATION_ID);
    // The swaps still stand.
    await expect(slotOn(page, "def-1")).toContainText("Diego");
    await expect(slotOn(page, "def-3")).toContainText("Mario");

    await corrections(page).getByRole("button", { name: /^Anular: Intercambio: Mario ↔ Diego/ }).click();
    await expect(slotOn(page, "def-1")).toContainText("Mario");
    await expect(slotOn(page, "def-3")).toContainText("Diego");

    // Restoring the swap brings it back.
    await corrections(page).getByRole("button", { name: /^Recuperar: Intercambio: Mario ↔ Diego/ }).click();
    await expect(slotOn(page, "def-1")).toContainText("Diego");
    expect(await snapshot(page)).toEqual(baseline);
  });

  test("a bench substitution takes the slot of the player who leaves, even after swaps (S33, S22)", async () => {
    // Elena stands in def-2 after the drag of the earlier test.
    await pitchMagnet(page, "Elena").click();
    await benchMagnet(page, "Hugo").click();
    await expect(substitutionBar(page)).toContainText("Sale Elena");
    await expect(substitutionBar(page)).toContainText("Entra Hugo");
    await expect(swapBar(page)).toHaveCount(0);
    await page.getByRole("button", { name: "Cambio", exact: true }).click();

    await expect(slotOn(page, "def-2")).toContainText("Hugo");
    await expect(benchMagnet(page, "Elena")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toHaveCount(0);
    await expectStored(pausedMatchId, "substitution");
  });

  test("a reload rebuilds the same layout from the stored events (S24)", async () => {
    await page.reload();
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeVisible();
    await expect(formationSelect(page)).toHaveValue(FORMATION_ID);
    await expect(slotOn(page, "def-1")).toContainText("Diego");
    await expect(slotOn(page, "def-2")).toContainText("Hugo");
    await expect(slotOn(page, "mid-1")).toContainText("Carmen");
    await expect(slotOn(page, "gk")).toContainText("Gema");
  });

  test("a free slot takes a player by tap and by drag, and records at once (S38, S39)", async () => {
    await page.goto(matchUrl(freeMatchId));
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeVisible();
    await expect(freeSlots(page)).toHaveCount(1);
    await expect(page.locator('[data-free-slot="fwd-1"]')).toBeVisible();
    const before = await snapshot(page);

    // Tap: lift a field player, then the free slot. No confirm bar.
    await pitchMagnet(page, "Elena").click();
    await page.locator('[data-free-slot="fwd-1"]').click();
    await expect(slotOn(page, "fwd-1")).toContainText("Elena");
    await expect(announcement(page)).toHaveText("Elena pasa a delantero.");
    await expect(corrections(page)).toContainText("Cambio de puesto: Elena pasa a delantero");
    await expect(swapBar(page)).toHaveCount(0);
    await expect(substitutionBar(page)).toHaveCount(0);
    await expect(freeSlots(page)).toHaveCount(1);
    await expect(page.locator('[data-free-slot="mid-1"]')).toBeVisible();

    // Drag: another player onto the slot that has just been left.
    await pitchMagnet(page, "Diego").dragTo(page.locator('[data-free-slot="mid-1"]'));
    await expect(slotOn(page, "mid-1")).toContainText("Diego");
    await expect(corrections(page)).toContainText("Cambio de puesto: Diego");
    await expect(page.locator('[data-free-slot="def-3"]')).toBeVisible();

    expect(await snapshot(page)).toEqual(before);

    // Undo the move of Elena: she goes back to mid-1, so the later move of Diego into it no longer fits. It is
    // ignored with a warning (never a crash) and the layout stays consistent (S27).
    await corrections(page).getByRole("button", { name: /^Anular: Cambio de puesto: Elena/ }).click();
    await expect(slotOn(page, "mid-1")).toContainText("Elena");
    await expect(slotOn(page, "def-3")).toContainText("Diego");
    await expect(page.getByText("Un intercambio o cambio de puesto se ha ignorado: el puesto no existía o estaba ocupado.")).toHaveCount(1);
  });

  test("before kickoff a substitution edits the starters with no false warning, and magnets show 0' (S14, S15, S30, S40, S41)", async () => {
    await page.goto(matchUrl(preMatchId));
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Empezar partido" })).toBeVisible();
    for (const [name, slot] of Object.entries(SLOT_OF)) {
      await expect(slotOn(page, slot)).toContainText(name);
      await expect(pitchMagnet(page, name)).toContainText("0'");
    }
    // The pitch is read-only: no formation select, no free slot, a tap selects nothing.
    await expect(formationSelect(page)).toHaveCount(0);
    await expect(freeSlots(page)).toHaveCount(0);
    await pitchMagnet(page, "Mario").click();
    await pitchMagnet(page, "Diego").click();
    await expect(swapBar(page)).toHaveCount(0);

    // Bench to pitch by drag works.
    await benchMagnet(page, "Hugo").dragTo(pitchMagnet(page, "Mario"));
    await expect(substitutionBar(page)).toContainText("Sale Mario");
    await expect(substitutionBar(page)).toContainText("Entra Hugo");
    await expect(substitutionBar(page).getByRole("status")).toHaveCount(0);
    await page.getByRole("button", { name: "Cambio", exact: true }).click();

    await expect(slotOn(page, "def-1")).toContainText("Hugo");
    await expect(benchMagnet(page, "Mario")).toHaveCount(1);
    await expect(pitchMagnet(page, "Hugo")).toContainText("0'");
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toHaveCount(0);
    await expect(page.getByText("El jugador que sale no estaba en el campo.")).toHaveCount(0);
    await expectStored(preMatchId, "substitution");
  });

  test("the pre-kickoff substitution survives a reload and the match then starts with the edited starters (S30)", async () => {
    await page.reload();
    await waitForClaim(page);
    await expect(page.getByRole("button", { name: "Empezar partido" })).toBeVisible();
    await expect(slotOn(page, "def-1")).toContainText("Hugo");
    await expect(benchMagnet(page, "Mario")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toHaveCount(0);

    await page.getByRole("button", { name: "Empezar partido" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect(pitchMagnet(page, "Hugo")).toHaveCount(1);
    await expect(pitchMagnet(page, "Mario")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toHaveCount(0);
  });
});
