import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import { FORMAT_PRESETS } from "../../src/domain/team";
import { adminClient, ensureCoach, localEnv, type Account } from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (it creates its own team and accounts); a deployed target skips it. Not tagged
// @smoke for the same reason: the smoke run has no database to write matches to.
test.skip(resolveE2eTarget(process.env).remote, "match-calendar e2e runs against the local Supabase stack only");

// Two sign-ins in total (GoTrue allows 30 per 5 minutes per IP): one member coach, one outsider.
const stamp = Date.now().toString(36);
const TEAM = `E2E Partidos ${stamp}`;
const COACH: Account = { email: `partidos-${stamp}@club.test`, displayName: `E2E Partidos ${stamp}`, password: "match-password-1" };
const OUTSIDER: Account = { email: `ajeno-${stamp}@club.test`, displayName: `E2E Ajeno ${stamp}`, password: "match-password-2" };
const FUTURE_RIVAL = `Futuro ${stamp}`;
const PAST_RIVAL = `Pasado ${stamp}`;

/** A Madrid-agnostic `YYYY-MM-DD` a whole month from today: far from any day boundary, so the section never flips mid-run. */
function dayFromToday(days: number): string {
  const day = new Date();
  day.setUTCDate(day.getUTCDate() + days);
  return day.toISOString().slice(0, 10);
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

const upcoming = (page: Page) => page.getByRole("list", { name: "Partidos próximos", exact: true }).getByRole("listitem");
const played = (page: Page) => page.getByRole("list", { name: "Partidos jugados", exact: true }).getByRole("listitem");
const archivedList = (page: Page) => page.getByRole("list", { name: "Partidos archivados", exact: true });

async function addMatch(page: Page, input: { opponent: string; date: string; time?: string; away?: boolean; round?: string }) {
  await page.getByRole("link", { name: "Añadir partido" }).click();
  await page.getByLabel("Rival", { exact: true }).fill(input.opponent);
  if (input.away) await page.getByLabel("Visitante", { exact: true }).check();
  await page.getByLabel("Fecha", { exact: true }).fill(input.date);
  if (input.time) await page.getByLabel("Hora", { exact: true }).fill(input.time);
  if (input.round) await page.getByLabel("Jornada", { exact: true }).fill(input.round);
  await page.getByRole("button", { name: "Añadir partido" }).click();
}

test.describe.serial("a coach plans the matches of a team", () => {
  let coach: Page;
  let outsider: Page;
  let coachId = "";
  let outsiderId = "";
  let teamId = "";
  let calendarUrl = "";

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    const admin = adminClient(localEnv());
    coachId = await ensureCoach(admin, COACH);
    outsiderId = await ensureCoach(admin, OUTSIDER);

    // The team has exactly one active kit, so the form must preselect it (S3.1).
    const team = await admin.from("teams").insert({ name: TEAM, format: FORMAT_PRESETS.F7 }).select("id").single();
    expect(team.error).toBeNull();
    teamId = team.data?.id as string;
    const kit = await admin.from("kits").insert({ team_id: teamId, name: "Home" });
    expect(kit.error).toBeNull();
    const membership = await admin.from("memberships").insert({ team_id: teamId, user_id: coachId });
    expect(membership.error).toBeNull();
    calendarUrl = `/equipos/${teamId}/partidos`;

    coach = await newPage(browser, baseURL);
    outsider = await newPage(browser, baseURL);
    await signIn(coach, COACH);
    await expect(coach).toHaveURL(/\/equipos$/);
    await signIn(outsider, OUTSIDER);
    await expect(outsider).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    // Fictitious data only, but the local stack is reused between runs: leave it as found (matches cascade).
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.auth.admin.deleteUser(outsiderId);
    await client.from("teams").delete().eq("name", TEAM);
    await coach.context().close();
    await outsider.context().close();
  });

  test("the team hub leads to a calendar that starts empty, section by section", async () => {
    await coach.goto(`/equipos/${teamId}`);
    await coach.getByRole("link", { name: "Partidos", exact: true }).click();

    await expect(coach).toHaveURL(new RegExp(`/equipos/${teamId}/partidos$`));
    await expect(coach.getByRole("heading", { level: 1, name: "Partidos" })).toBeVisible();
    await expect(coach.getByText("No hay partidos próximos. Añade el primero.")).toBeVisible();
    await expect(coach.getByText("Todavía no hay partidos jugados.")).toBeVisible();
    await expect(coach.getByRole("heading", { name: "Archivados" })).toHaveCount(0);
  });

  test("a future and a past match land in Próximos and Jugados (S13.1) and the only kit is preselected (S3.1)", async () => {
    await coach.goto(calendarUrl);
    await coach.getByRole("link", { name: "Añadir partido" }).click();
    await expect(coach.getByLabel("Home", { exact: true })).toBeChecked();
    await expect(coach.getByLabel("Minutos por periodo")).toHaveValue("30");
    await coach.goBack();

    await addMatch(coach, { opponent: FUTURE_RIVAL, date: dayFromToday(30), time: "16:00", round: "7" });
    await expect(coach.locator("p[role=alert]")).toHaveCount(0);
    await expect(coach.getByRole("status")).toHaveText("Añadido correctamente.");
    await expect(upcoming(coach).filter({ hasText: FUTURE_RIVAL })).toContainText("16:00");
    await expect(upcoming(coach).filter({ hasText: FUTURE_RIVAL })).toContainText("Jornada 7");
    await expect(upcoming(coach).filter({ hasText: FUTURE_RIVAL })).toContainText("Home");
    await expect(upcoming(coach).filter({ hasText: FUTURE_RIVAL })).toContainText("Local");

    await coach.goto(calendarUrl);
    await addMatch(coach, { opponent: PAST_RIVAL, date: dayFromToday(-30), away: true });
    await expect(coach.getByRole("status")).toHaveText("Añadido correctamente.");
    await expect(played(coach).filter({ hasText: PAST_RIVAL })).toContainText("Visitante");
    await expect(upcoming(coach).filter({ hasText: PAST_RIVAL })).toHaveCount(0);
    await expect(played(coach).filter({ hasText: FUTURE_RIVAL })).toHaveCount(0);
  });

  test("a match without time shows Hora por confirmar (S13.2)", async () => {
    await coach.goto(calendarUrl);
    await expect(played(coach).filter({ hasText: PAST_RIVAL })).toContainText("Hora por confirmar");
    await expect(upcoming(coach).filter({ hasText: FUTURE_RIVAL })).not.toContainText("Hora por confirmar");
  });

  test("a time that does not exist on the day the clocks go forward is refused with its own message (S4.2)", async () => {
    await coach.goto(calendarUrl);
    // Last Sunday of March 2027: 02:00 jumps to 03:00 in Madrid, so 02:30 never happens.
    await addMatch(coach, { opponent: `Cambio ${stamp}`, date: "2027-03-28", time: "02:30" });

    await expect(coach).toHaveURL(new RegExp(`/partidos/nuevo\\?error=hora-inexistente$`));
    await expect(coach.locator("p[role=alert]")).toContainText("Esa hora no existe ese día por el cambio de hora.");
    await coach.goto(calendarUrl);
    await expect(coach.getByText(`Cambio ${stamp}`)).toHaveCount(0);
  });

  test("editing the duration of a match keeps the format of the team (S9.4)", async () => {
    await coach.goto(`/equipos/${teamId}`);
    await expect(coach.getByText("Fútbol 7 · 2 × 30 min")).toBeVisible();

    await coach.goto(calendarUrl);
    await upcoming(coach).filter({ hasText: FUTURE_RIVAL }).getByRole("link", { name: `Editar partido contra ${FUTURE_RIVAL}` }).click();
    await expect(coach.getByLabel("Minutos por periodo")).toHaveValue("30");
    await coach.getByLabel("Minutos por periodo").fill("20");
    await coach.getByRole("button", { name: "Guardar partido" }).click();
    await expect(coach.getByRole("status")).toHaveText("Cambios guardados.");

    await upcoming(coach).filter({ hasText: FUTURE_RIVAL }).getByRole("link", { name: `Editar partido contra ${FUTURE_RIVAL}` }).click();
    await expect(coach.getByLabel("Minutos por periodo")).toHaveValue("20");
    await expect(coach.getByLabel("Rival")).toHaveValue(FUTURE_RIVAL);

    await coach.goto(`/equipos/${teamId}`);
    await expect(coach.getByText("Fútbol 7 · 2 × 30 min")).toBeVisible();
  });

  test("archiving hides a match, Archivados shows it read-only and Recuperar brings it back (S8.1)", async () => {
    await coach.goto(calendarUrl);
    await played(coach).filter({ hasText: PAST_RIVAL }).getByRole("link", { name: `Editar partido contra ${PAST_RIVAL}` }).click();
    await coach.getByRole("button", { name: "Archivar partido" }).click();

    await expect(coach.getByRole("status")).toHaveText("Archivado. Puedes recuperarlo desde Archivados.");
    await expect(played(coach).filter({ hasText: PAST_RIVAL })).toHaveCount(0);
    await expect(archivedList(coach).getByText(PAST_RIVAL)).toBeVisible();

    await archivedList(coach).getByRole("link", { name: `Ver partido contra ${PAST_RIVAL}` }).click();
    await expect(coach.getByText("Este partido está archivado. Recupéralo para poder editarlo.")).toBeVisible();
    await expect(coach.getByLabel("Rival")).toHaveCount(0);
    await expect(coach.getByRole("button", { name: "Guardar partido" })).toHaveCount(0);

    await coach.goto(calendarUrl);
    await archivedList(coach).getByRole("button", { name: `Recuperar partido contra ${PAST_RIVAL}` }).click();
    await expect(coach.getByRole("status")).toHaveText("Recuperado correctamente.");
    await expect(played(coach).filter({ hasText: PAST_RIVAL })).toHaveCount(1);
    await expect(coach.getByRole("heading", { name: "Archivados" })).toHaveCount(0);
  });

  test("the calendar screens keep thumb-sized targets and never overflow at 390 and 1440", async () => {
    const editHref = await upcoming(coach).first().getByRole("link", { name: /^Editar partido/ }).getAttribute("href");
    const screens = [calendarUrl, `${calendarUrl}/nuevo`, editHref as string];
    for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
      await coach.setViewportSize(size);
      for (const url of screens) {
        await coach.goto(url);
        await expect(coach.getByRole("heading", { level: 1 })).toBeVisible();
        const widths = await coach.evaluate(() => ({
          scrollWidth: document.documentElement.scrollWidth,
          clientWidth: document.documentElement.clientWidth,
        }));
        expect(widths.scrollWidth, `${url} ${size.width}`).toBeLessThanOrEqual(widths.clientWidth);

        const targets = coach.locator("button, [data-tone], input[type=text], input[type=date], input[type=time]");
        const total = await targets.count();
        expect(total, `${url} has targets`).toBeGreaterThan(0);
        for (let i = 0; i < total; i++) {
          const box = await targets.nth(i).boundingBox();
          expect(box, `${url} target ${i} has a box`).not.toBeNull();
          expect(box!.height, `${url} target ${i} height at ${size.width}`).toBeGreaterThanOrEqual(56);
        }
      }
    }
  });

  test("a user who is not in the team gets 404 on the calendar, the form and a match, and sees none of its data (S13.3)", async () => {
    const matchHref = await coach.goto(calendarUrl).then(() =>
      upcoming(coach).first().getByRole("link", { name: /^Editar partido/ }).getAttribute("href"),
    );

    for (const url of [calendarUrl, `${calendarUrl}/nuevo`, matchHref as string]) {
      const response = await outsider.goto(url);
      expect(response?.status(), url).toBe(404);
      await expect(outsider.getByText(FUTURE_RIVAL)).toHaveCount(0);
    }
  });
});
