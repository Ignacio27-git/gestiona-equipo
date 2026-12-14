import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import {
  ADMIN_ACCOUNT,
  adminClient,
  ensureCoach,
  localEnv,
  TEAM_NAME,
  type Account,
} from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (the accounts come from global-setup); a deployed target skips it.
test.skip(resolveE2eTarget(process.env).remote, "team-management e2e runs against the local Supabase stack only");

// Two sign-ins in total (GoTrue allows 30 per 5 minutes per IP): one admin, one coach.
const stamp = Date.now().toString(36);
const TEAM = `E2E Plantilla ${stamp}`;
const LONG_NAME = "Maximiliano Hernández-Domínguez de la Cruz Fernández";
const COACH: Account = { email: `plantilla-${stamp}@club.test`, displayName: `E2E Plantilla ${stamp}`, password: "squad-password-1" };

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

/** The first line of each row of the active squad is the number, the second the name. */
const squadRows = (page: Page) => page.getByRole("list", { name: "Jugadores", exact: true }).getByRole("listitem");

async function addPlayer(page: Page, input: { name: string; position?: string; home?: string; away?: string }) {
  await page.getByRole("link", { name: "Añadir jugador" }).click();
  await page.getByLabel("Nombre", { exact: true }).fill(input.name);
  if (input.position) await page.getByLabel(input.position, { exact: true }).check();
  if (input.home) await page.getByLabel("Dorsal · Home").fill(input.home);
  if (input.away) await page.getByLabel("Dorsal · Away").fill(input.away);
  await page.getByRole("button", { name: "Añadir jugador" }).click();
}

test.describe.serial("a coach manages the squad of a team the admin created", () => {
  let admin: Page;
  let coach: Page;
  let teamId = "";
  let coachId = "";
  let squadUrl = "";

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    admin = await newPage(browser, baseURL);
    coach = await newPage(browser, baseURL);
    coachId = await ensureCoach(adminClient(localEnv()), COACH);
    await signIn(admin, ADMIN_ACCOUNT);
    await expect(admin).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    // Fictitious data only, but the local stack is reused between runs: leave it as found.
    const client = adminClient(localEnv());
    await client.auth.admin.deleteUser(coachId);
    await client.from("teams").delete().eq("name", TEAM);
    await admin.context().close();
    await coach.context().close();
  });

  test("the admin creates an F7 team with its first kit and reaches its format page (S-SMU-7, S-TFS-6)", async () => {
    await admin.goto("/admin/equipos/nuevo");
    await admin.getByLabel("Nombre del equipo").fill(TEAM);
    await admin.getByLabel("Nombre de la primera equipación").fill("Home");
    await admin.getByLabel("Fútbol 7 · 2 × 30 min").check();
    await admin.getByRole("button", { name: "Crear equipo" }).click();
    await expect(admin.getByRole("heading", { level: 1, name: TEAM })).toBeVisible();
    teamId = /\/admin\/equipos\/([0-9a-f-]{36})/.exec(admin.url())?.[1] as string;
    expect(teamId).toBeTruthy();

    await admin.goto(`/equipos/${teamId}`);
    await expect(admin.getByRole("list", { name: "Equipaciones", exact: true }).getByRole("listitem")).toHaveCount(1);
    await admin.getByRole("link", { name: "Formato y reglas" }).click();
    await expect(admin.getByRole("heading", { level: 1, name: "Formato y reglas" })).toBeVisible();
    await expect(admin.getByText("Los partidos ya creados conservan el formato con el que se crearon.")).toBeVisible();

    // The coach joins the team (assignment itself is covered by the admin spec).
    const added = await adminClient(localEnv()).from("memberships").insert({ team_id: teamId, user_id: coachId });
    expect(added.error).toBeNull();
  });

  test("the coach adds a second kit, then a player with a position and a number per kit (S-SMU-1)", async () => {
    await signIn(coach, COACH);
    await expect(coach).toHaveURL(/\/equipos$/);
    await coach.goto(`/equipos/${teamId}`);
    await coach.getByLabel("Nueva equipación").fill("Away");
    await coach.getByRole("button", { name: "Añadir equipación" }).click();
    await expect(coach.getByRole("status")).toHaveText("Añadido correctamente.");

    await coach.goto(`/equipos/${teamId}/plantilla`);
    await expect(coach.getByText("Todavía no hay jugadores. Añade el primero.")).toBeVisible();
    await addPlayer(coach, { name: "Lucía", position: "Medio", home: "7", away: "11" });

    await expect(coach.locator("p[role=alert]")).toHaveCount(0);
    await expect(coach.getByRole("status")).toHaveText("Añadido correctamente.");
    const row = squadRows(coach).filter({ hasText: "Lucía" });
    await expect(row).toContainText("7");
    await expect(row).toContainText("MED");
    squadUrl = `/equipos/${teamId}/plantilla`;

    // The details survive a reload and show on the edit form.
    await coach.reload();
    await row.getByRole("link", { name: "Editar a Lucía" }).click();
    await expect(coach.getByLabel("Nombre", { exact: true })).toHaveValue("Lucía");
    await expect(coach.getByLabel("Medio", { exact: true })).toBeChecked();
    await expect(coach.getByLabel("Dorsal · Home")).toHaveValue("7");
    await expect(coach.getByLabel("Dorsal · Away")).toHaveValue("11");
  });

  test("a repeated number saves and only warns (S-SMU-6)", async () => {
    await coach.goto(squadUrl);
    await addPlayer(coach, { name: "Marta", home: "7" });

    await expect(coach.getByRole("status")).toContainText("Otro jugador ya lleva ese dorsal");
    await expect(squadRows(coach).filter({ hasText: "Marta" })).toContainText("Dorsal repetido");
    await expect(squadRows(coach).filter({ hasText: "Lucía" })).toContainText("Dorsal repetido");
    await addPlayer(coach, { name: "Elena", position: "Portero" });
    await expect(squadRows(coach)).toHaveCount(3);

    // A number out of range is refused with a closed message and nothing is saved.
    await addPlayer(coach, { name: "Rechazada", home: "100" });
    await expect(coach.locator("p[role=alert]")).toHaveText("Dorsal: un número entero entre 1 y 99.");
    await coach.goto(squadUrl);
    await expect(squadRows(coach)).toHaveCount(3);
  });

  test("the manual order moves with Subir and Bajar and persists", async () => {
    await coach.goto(squadUrl);
    await expect(squadRows(coach).nth(0)).toContainText("Lucía");

    await coach.getByRole("button", { name: "Bajar a Lucía" }).click();
    await expect(squadRows(coach).nth(0)).toContainText("Marta");
    await expect(squadRows(coach).nth(1)).toContainText("Lucía");

    await coach.reload();
    await expect(squadRows(coach).nth(0)).toContainText("Marta");
    await coach.getByRole("button", { name: "Subir a Lucía" }).click();
    await expect(squadRows(coach).nth(0)).toContainText("Lucía");
  });

  test("the last sort is remembered on this device after a reload (3.1)", async () => {
    await coach.goto(squadUrl);
    await coach.getByRole("button", { name: "Portero primero" }).click();
    await expect(coach.getByRole("button", { name: "Portero primero" })).toHaveAttribute("aria-pressed", "true");
    await expect(squadRows(coach).nth(0)).toContainText("Elena");
    await expect(squadRows(coach).nth(2)).toContainText("Marta");
    await expect(coach.getByRole("button", { name: /Subir a/ })).toHaveCount(0);

    await coach.goto(`/equipos/${teamId}/plantilla`);
    await expect(coach.getByRole("button", { name: "Portero primero" })).toHaveAttribute("aria-pressed", "true");
    await expect(squadRows(coach).nth(0)).toContainText("Elena");

    await coach.getByRole("button", { name: "Dorsal" }).click();
    await expect(squadRows(coach).nth(0)).toContainText("Lucía");
    await expect(squadRows(coach).nth(2)).toContainText("Elena");
    await coach.getByRole("group", { name: "Dorsales de la equipación" }).getByRole("button", { name: "Away" }).click();
    await expect(squadRows(coach).nth(0)).toContainText("11");

    await coach.goto(`/equipos/${teamId}/plantilla?orden=manual`);
    await expect(coach.getByRole("button", { name: "Manual" })).toHaveAttribute("aria-pressed", "true");
    await coach.getByRole("button", { name: "Manual" }).click();
  });

  test("archiving hides a player and Archivados brings her back (S-SMU-5)", async () => {
    await coach.goto(squadUrl);
    await squadRows(coach).filter({ hasText: "Marta" }).getByRole("link", { name: "Editar a Marta" }).click();
    await coach.getByRole("button", { name: "Archivar jugador" }).click();

    await expect(coach.getByRole("status")).toHaveText("Archivado. Puedes recuperarlo desde Archivados.");
    await expect(squadRows(coach)).toHaveCount(2);
    await expect(squadRows(coach).filter({ hasText: "Marta" })).toHaveCount(0);
    const archived = coach.getByRole("list", { name: "Jugadores archivados" });
    await expect(archived.getByText("Marta")).toBeVisible();

    await archived.getByRole("button", { name: "Recuperar a Marta" }).click();
    await expect(coach.getByRole("status")).toHaveText("Recuperado correctamente.");
    await expect(squadRows(coach)).toHaveCount(3);
    await expect(coach.getByRole("heading", { name: "Archivados" })).toHaveCount(0);
  });

  test("the squad screens keep thumb-sized targets and never overflow, light and dark, at 390 and 1440 (S-SMU-7)", async () => {
    await coach.goto(squadUrl);
    await addPlayer(coach, { name: LONG_NAME, position: "Delantero", home: "7", away: "7" });
    await expect(squadRows(coach).filter({ hasText: LONG_NAME })).toBeVisible();
    const editHref = await squadRows(coach).first().getByRole("link", { name: /^Editar a / }).getAttribute("href");

    const screens = [squadUrl, `${squadUrl}/nuevo`, editHref as string, `/equipos/${teamId}`];
    for (const colorScheme of ["light", "dark"] as const) {
      await coach.emulateMedia({ colorScheme });
      for (const size of [{ width: 390, height: 844 }, { width: 1440, height: 900 }]) {
        await coach.setViewportSize(size);
        for (const url of screens) {
          await coach.goto(url);
          await expect(coach.getByRole("heading", { level: 1 })).toBeVisible();
          const widths = await coach.evaluate(() => ({
            scrollWidth: document.documentElement.scrollWidth,
            clientWidth: document.documentElement.clientWidth,
          }));
          expect(widths.scrollWidth, `${url} ${colorScheme} ${size.width}`).toBeLessThanOrEqual(widths.clientWidth);

          const targets = coach.locator("button, [data-tone], input[type=text]");
          const total = await targets.count();
          expect(total, `${url} has targets`).toBeGreaterThan(0);
          for (let i = 0; i < total; i++) {
            const box = await targets.nth(i).boundingBox();
            expect(box, `${url} target ${i} has a box`).not.toBeNull();
            expect(box!.height, `${url} target ${i} height at ${size.width}`).toBeGreaterThanOrEqual(56);
          }
        }
      }
    }
  });

  test("a coach is refused the format page and a team that is not theirs answers 404 (S-TFS-6)", async () => {
    await coach.goto(`/equipos/${teamId}/formato`);
    await expect(coach).toHaveURL(new RegExp(`/equipos/${teamId}\\?error=sin-permiso$`));
    await expect(coach.locator("p[role=alert]")).toHaveText("No tienes permiso para hacer esto.");
    await expect(coach.getByRole("link", { name: "Formato y reglas" })).toHaveCount(0);

    const other = await adminClient(localEnv()).from("teams").select("id").eq("name", TEAM_NAME).single();
    const response = await coach.goto(`/equipos/${other.data?.id as string}/plantilla`);
    expect(response?.status()).toBe(404);
  });
});
