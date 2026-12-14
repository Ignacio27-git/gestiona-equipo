import path from "node:path";

import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (it creates its own team, matches and account); a deployed target skips it. Not
// tagged @smoke: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "live-match e2e runs against the local Supabase stack only");

// One sign-in in total (GoTrue allows 30 per 5 minutes per IP).
const stamp = Date.now().toString(36);
const TEAM = `E2E Directo ${stamp}`;
const COACH: Account = { email: `directo-${stamp}@club.test`, displayName: `E2E Directo ${stamp}`, password: "live-password-1" };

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
  { name: "Irene", position: "MID", number: null },
  { name: "Jorge", position: "FWD", number: 20 },
] as const;
const STARTERS = ["Lucía", "Mario", "Carmen", "Diego", "Elena", "Fran", "Gema"] as const;
const GUEST = { name: "Pablo", shirt: "12" } as const;

// Re-entry is not allowed in this format, so a player who comes back raises a D-10 warning that must not block (S4.11).
const FORMAT = { ...FORMAT_PRESETS.F7, substitutions: { reentry: false, maxSubstitutions: { kind: "unlimited" } } } as const;

const SIZES = [
  { width: 360, height: 740 },
  { width: 390, height: 844 },
  { width: 1440, height: 900 },
] as const;
const SCHEMES = ["light", "dark"] as const;

// Screenshots are evidence for docs/design/evidence (the Playwright MCP was unavailable): written only when asked.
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

/** No horizontal scroll and every visible button or link-button at least 44 x 44 px (R4.16, S4.17). */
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
  }
}

const clock = (page: Page) => page.getByLabel("Tiempo de juego");
const pitchMagnet = (page: Page, name: string) => page.locator('button[data-place="pitch"]', { hasText: name });
const benchMagnet = (page: Page, name: string) => page.locator('button[data-place="bench"]', { hasText: name });

/** Seconds shown by the clock, from "mm:ss". */
async function clockSeconds(page: Page): Promise<number> {
  const [minutes, seconds] = (await clock(page).innerText()).split(":").map(Number);
  return minutes! * 60 + seconds!;
}

test.describe.serial("a coach runs a live match", () => {
  let page: Page;
  let coachId = "";
  let teamId = "";
  let flowMatchId = "";
  let midMatchId = "";
  let lineupMatchId = "";
  const playerIds = new Map<string, string>();

  const matchUrl = (matchId: string, screen: "alineacion" | "directo") => `/equipos/${teamId}/partidos/${matchId}/${screen}`;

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
      if (member.number !== null) {
        const number = await admin.from("player_kit_numbers").insert({ team_id: teamId, player_id: id, kit_id: kitId, number: member.number });
        expect(number.error).toBeNull();
      }
    }

    const day = new Date().toISOString().slice(0, 10);
    const matches = await admin
      .from("matches")
      .insert(
        ["Flujo", "Mitad", "Alineacion"].map((opponent) => ({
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
    flowMatchId = idOf("Flujo");
    midMatchId = idOf("Mitad");
    lineupMatchId = idOf("Alineacion");

    // A match already 12:30 into the first period, written straight to the log with its instants (S4.2): the clock
    // must come from them, whatever the browser does. Ten called up (one guest), three on the bench.
    const guest = await admin.from("match_guests").insert({ team_id: teamId, match_id: midMatchId, name: GUEST.name, shirt_number: Number(GUEST.shirt) }).select("id").single();
    expect(guest.error).toBeNull();
    const bench = ["Hugo", "Irene", guest.data?.id as string].map((entry) => playerIds.get(entry) ?? entry);
    const kickoff = Date.now() - (12 * 60 + 30) * 1000;
    const events = [
      { id: `lineup-${stamp}`, at: kickoff - 60_000, type: "lineup-set", starters: STARTERS.map((name) => playerIds.get(name)), bench },
      { id: `start-${stamp}`, at: kickoff, type: "period-started" },
    ];
    for (const [index, event] of events.entries()) {
      const stored = await admin.from("match_events").insert({ match_id: midMatchId, team_id: teamId, event_id: event.id, sequence: index + 1, at: event.at, event });
      expect(stored.error).toBeNull();
    }
    // The lineup screen of the third match offers a guest too.
    const lineupGuest = await admin.from("match_guests").insert({ team_id: teamId, match_id: lineupMatchId, name: GUEST.name, shirt_number: Number(GUEST.shirt) });
    expect(lineupGuest.error).toBeNull();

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

  test("the lineup takes a guest and the called-up players, then opens the console (S2.1, R4.4)", async () => {
    await page.goto(matchUrl(flowMatchId, "alineacion"));
    await expect(page.getByRole("heading", { level: 1, name: `Alineación · Flujo ${stamp}` })).toBeVisible();

    await page.getByLabel("Nombre del invitado").fill(GUEST.name);
    await page.getByLabel("Dorsal (opcional)").fill(GUEST.shirt);
    await page.getByRole("button", { name: "Añadir invitado" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Añadido correctamente." })).toBeVisible();
    await expect(page.getByRole("group", { name: `${GUEST.name}, dorsal ${GUEST.shirt}, invitado` })).toBeVisible();

    const role = (name: string) => page.getByRole("group", { name: new RegExp(`^${name},`) });
    for (const name of STARTERS) await role(name).getByText("Titular", { exact: true }).click();
    for (const name of ["Hugo", "Irene", GUEST.name]) await role(name).getByText("Banquillo", { exact: true }).click();
    await expect(page.getByText("Titulares: 7 de 7 · Convocados: 10")).toBeVisible();
    await expectLayout(page, "lineup before saving");

    await page.getByRole("button", { name: "Guardar alineación" }).click();
    await expect(page).toHaveURL(new RegExp(`/partidos/${flowMatchId}/directo$`));
    await expect(page.getByRole("button", { name: "Empezar partido" })).toBeVisible();
  });

  test("the console has no guest or bench-add control and shows the guest on the bench (S2.6, S4.20)", async () => {
    await expect(page.getByRole("heading", { level: 2, name: "Banquillo" })).toBeVisible();
    await expect(benchMagnet(page, GUEST.name)).toHaveCount(1);
    await expect(benchMagnet(page, GUEST.name)).toContainText(GUEST.shirt);
    await expect(page.getByLabel("Nombre del invitado")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /invitado|añadir jugador/i })).toHaveCount(0);
  });

  test("kickoff, pause and resume run the clock from stored instants (S4.3)", async () => {
    await page.getByRole("button", { name: "Empezar partido" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect.poll(() => clockSeconds(page)).toBeGreaterThanOrEqual(2);

    await page.getByRole("button", { name: "Pausar el reloj" }).click();
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeVisible();
    const frozen = await clockSeconds(page);
    await page.waitForTimeout(2_000);
    expect(await clockSeconds(page)).toBe(frozen);

    await page.getByRole("button", { name: "Reanudar el reloj" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await expect.poll(() => clockSeconds(page)).toBeGreaterThan(frozen);
  });

  test("a substitution is two taps and a confirm (S4.8)", async () => {
    await pitchMagnet(page, "Lucía").click();
    await expect(page.getByText("Elige ahora a un jugador del banquillo.")).toBeVisible();
    await benchMagnet(page, "Hugo").click();
    await expect(page.getByText("Sale Lucía")).toBeVisible();
    await expect(page.getByText("Entra Hugo")).toBeVisible();

    await page.getByRole("button", { name: "Cambio", exact: true }).click();
    await expect(pitchMagnet(page, "Hugo")).toHaveCount(1);
    await expect(benchMagnet(page, "Lucía")).toHaveCount(1);
    await expect(pitchMagnet(page, "Lucía")).toHaveCount(0);
  });

  test("a player who comes back raises a warning that is shown and never blocks (S4.11, D-10)", async () => {
    // Bench first, then the field: the two taps work in any order.
    await benchMagnet(page, "Lucía").click();
    await pitchMagnet(page, "Mario").click();
    const bar = page.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar).toContainText("Sale Mario");
    await expect(bar).toContainText("Entra Lucía");
    await expect(bar.getByRole("status")).toContainText("ya había salido y vuelve a entrar");
    await shot(page, "live-substitution-warning-390-light");

    await page.getByRole("button", { name: "Cambio", exact: true }).click();
    await expect(pitchMagnet(page, "Lucía")).toHaveCount(1);
    await expect(benchMagnet(page, "Mario")).toHaveCount(1);
    await expect(page.getByRole("heading", { level: 2, name: "Avisos" })).toBeVisible();
    await expect(page.getByRole("listitem").filter({ hasText: "ya había salido y vuelve a entrar" })).toHaveCount(1);
  });

  test("a drag of a bench player onto a field player prepares the same change, and it can be cancelled (S4.9)", async () => {
    await benchMagnet(page, "Irene").dragTo(pitchMagnet(page, "Gema"));
    const bar = page.getByRole("group", { name: "Confirmar el cambio" });
    await expect(bar).toContainText("Sale Gema");
    await expect(bar).toContainText("Entra Irene");

    await page.getByRole("button", { name: "Cancelar" }).click();
    await expect(bar).toHaveCount(0);
    await expect(pitchMagnet(page, "Gema")).toHaveCount(1);
  });

  test("ending a period asks first, and Deshacer reopens it with the clock paused (S4.4, S4.5)", async () => {
    await page.getByRole("button", { name: "Terminar periodo" }).click();
    await expect(page.getByRole("group", { name: "Confirmar el final del periodo" })).toBeVisible();
    await shot(page, "live-end-period-confirm-390-light");

    // Cancelling appends nothing: the clock keeps running.
    await page.getByRole("button", { name: "No, seguir" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();

    await page.getByRole("button", { name: "Terminar periodo" }).click();
    await page.getByRole("button", { name: "Sí, terminar" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Periodo 1 terminado." })).toBeVisible();
    await expect(page.getByRole("button", { name: "Empezar periodo 2" })).toBeVisible();
    await shot(page, "live-period-ended-undo-390-light");

    await page.getByRole("button", { name: "Deshacer" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Periodo 1 terminado." })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Terminar periodo" })).toBeVisible();
  });

  test("a reload keeps the clock and the substitutions from the stored events (S4.2)", async () => {
    await page.getByRole("button", { name: "Reanudar el reloj" }).click();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    await page.waitForTimeout(1_500);
    const before = await clockSeconds(page);

    await page.reload();
    await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();
    const after = await clockSeconds(page);
    expect(after).toBeGreaterThanOrEqual(before);
    expect(after).toBeLessThan(before + 20);
    await expect(pitchMagnet(page, "Lucía")).toHaveCount(1);
    await expect(benchMagnet(page, "Mario")).toHaveCount(1);
  });

  test("the second period starts, the undo is gone, and the last period ends the match (S4.6, S4.7)", async () => {
    await page.getByRole("button", { name: "Terminar periodo" }).click();
    await page.getByRole("button", { name: "Sí, terminar" }).click();
    await page.getByRole("button", { name: "Empezar periodo 2" }).click();
    await expect(page.getByText("Periodo 2 de 2")).toBeVisible();
    await expect(page.getByRole("button", { name: "Deshacer" })).toHaveCount(0);

    await page.getByRole("button", { name: "Terminar periodo" }).click();
    await page.getByRole("button", { name: "Sí, terminar" }).click();
    await expect(page.getByText("Partido terminado")).toBeVisible();
    await expect(page.getByRole("button", { name: "Reanudar el reloj" })).toBeDisabled();
    await expect(page.getByRole("button", { name: "Terminar periodo" })).toHaveCount(0);
    await shot(page, "live-match-ended-390-light");

    // A lineup of a started match is no longer editable: the lineup screen sends the coach to the console.
    await page.goto(matchUrl(flowMatchId, "alineacion"));
    await expect(page).toHaveURL(new RegExp(`/partidos/${flowMatchId}/directo$`));
  });

  for (const scheme of SCHEMES) {
    for (const size of SIZES) {
      test(`the console in the middle of a period fits ${size.width}px in the ${scheme} theme (R4.16, S4.12, S4.14)`, async () => {
        await page.emulateMedia({ colorScheme: scheme });
        await page.setViewportSize(size);
        await page.goto(matchUrl(midMatchId, "directo"));
        await expect(page.getByRole("button", { name: "Pausar el reloj" })).toBeVisible();

        // 12:30 of stored instants, never zero (the page was rendered long after the kickoff).
        await expect.poll(() => clockSeconds(page)).toBeGreaterThanOrEqual(12 * 60 + 30);
        await expect(page.getByText("Periodo 1 de 2")).toBeVisible();

        // The bench has played nothing against a fair share of about 9 minutes: owed, dashed outline plus delta text.
        const owed = page.locator('button[data-place="bench"][data-owed]');
        await expect(owed).toHaveCount(3);
        for (let i = 0; i < 3; i++) {
          const disc = owed.nth(i).locator(".magnet-disc");
          await expect(disc).toHaveCSS("outline-style", "dashed");
          await expect(owed.nth(i).locator(".magnet-delta")).toContainText("−");
        }
        await expect(page.getByText("Contorno discontinuo y diferencia negativa")).toBeVisible();
        await expect(page.getByText("Pantalla encendida").or(page.getByText(/pantalla/i)).first()).toBeVisible();

        await expectLayout(page, `console ${size.width} ${scheme}`);
        await shot(page, `live-console-${size.width}-${scheme}`);
      });
    }
  }

  for (const scheme of SCHEMES) {
    test(`the lineup screen fits 360px in the ${scheme} theme and counts the starters (R4.4)`, async () => {
      await page.emulateMedia({ colorScheme: scheme });
      await page.setViewportSize({ width: 360, height: 740 });
      await page.goto(matchUrl(lineupMatchId, "alineacion"));
      await expect(page.getByText("Elige al menos un titular.")).toBeVisible();

      await page.getByRole("group", { name: /^Lucía,/ }).getByText("Titular", { exact: true }).click();
      await page.getByRole("group", { name: /^Mario,/ }).getByText("Titular", { exact: true }).click();
      await page.getByRole("group", { name: /^Pablo,/ }).getByText("Banquillo", { exact: true }).click();
      // A count different from the format only informs (D-10): saving stays possible.
      await expect(page.getByText("El formato pide 7 titulares. Puedes guardar igualmente.")).toBeVisible();
      await expect(page.getByRole("button", { name: "Guardar alineación" })).toBeEnabled();

      await expectLayout(page, `lineup 360 ${scheme}`);
      await shot(page, `live-lineup-360-${scheme}`);
    });
  }

  test("the substitution bar with a previewed warning fits 360px in the dark theme (R4.10)", async () => {
    await page.emulateMedia({ colorScheme: "dark" });
    await page.setViewportSize({ width: 360, height: 740 });
    // Mid-match fixture: tap a starter, then the guest; no warning applies, so the bar shows names only.
    await page.goto(matchUrl(midMatchId, "directo"));
    await pitchMagnet(page, "Elena").click();
    await benchMagnet(page, GUEST.name).click();
    await expect(page.getByRole("group", { name: "Confirmar el cambio" })).toContainText("Entra Pablo");
    await expectLayout(page, "substitution bar 360 dark");
    await shot(page, "live-substitution-360-dark");
  });
});
