import { devices, expect, test, type Browser, type Page } from "@playwright/test";

import {
  ADMIN_ACCOUNT,
  adminClient,
  COACH_WITH_TEAM,
  localEnv,
  TEAM_NAME,
  type Account,
} from "./support/accounts";
import { resolveE2eTarget } from "./support/e2e-target";

// Needs the local Supabase stack (the accounts come from global-setup); a deployed target skips it.
test.skip(resolveE2eTarget(process.env).remote, "admin e2e runs against the local Supabase stack only");

// Sign-ins are scarce (GoTrue allows 30 per 5 minutes per IP): this file signs in 8 times in total.
const stamp = Date.now().toString(36);
const TEAM = `E2E Equipo ${stamp}`;
const COACH: Account = { email: `coach-${stamp}@club.test`, displayName: `E2E Coach ${stamp}`, password: "first-password-1" };
const NEW_PASSWORD = "second-password-2";
const GENERIC_ERROR = "Correo o contraseña incorrectos.";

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

test("an anonymous visitor of the admin area is sent to login", async ({ page }) => {
  await page.goto("/admin/entrenadores");

  await expect(page).toHaveURL(/\/entrar\?next=%2Fadmin%2Fentrenadores$/);
});

test("a coach is denied the admin area (S-CA-16)", async ({ page }) => {
  await signIn(page, COACH_WITH_TEAM);
  await expect(page).toHaveURL(/\/equipos$/);
  await expect(page.getByRole("link", { name: "Administración" })).toHaveCount(0);

  for (const path of ["/admin/entrenadores", "/admin/equipos", "/admin/equipos/nuevo", "/admin/entrenadores/nuevo"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/equipos$/);
    await expect(page.getByRole("heading", { level: 1, name: "Mis equipos" })).toBeVisible();
  }
});

test.describe.serial("a club admin manages coaches and teams", () => {
  let admin: Page;
  let coach: Page;
  let teamUrl = "";
  let coachUrl = "";

  test.beforeAll(async ({ browser }, testInfo) => {
    const baseURL = testInfo.project.use.baseURL as string;
    admin = await newPage(browser, baseURL);
    coach = await newPage(browser, baseURL);
    await signIn(admin, ADMIN_ACCOUNT);
    await expect(admin).toHaveURL(/\/equipos$/);
  });

  test.afterAll(async () => {
    // Fictitious data only, but the local stack is reused between runs: leave it as found.
    const client = adminClient(localEnv());
    const { data } = await client.auth.admin.listUsers({ perPage: 1000 });
    for (const user of data.users.filter((candidate) => candidate.email === COACH.email)) {
      await client.auth.admin.deleteUser(user.id);
    }
    await client.from("teams").delete().eq("name", TEAM);
    await admin.context().close();
    await coach.context().close();
  });

  test("creates a team from the F8 preset", async () => {
    await admin.goto("/admin/equipos/nuevo");
    await admin.getByLabel("Nombre del equipo").fill(TEAM);
    await admin.getByLabel("Nombre de la primera equipación").fill("Home");
    await admin.getByLabel("Fútbol 8 · 2 × 30 min").check();
    await admin.getByRole("button", { name: "Crear equipo" }).click();

    await expect(admin.getByRole("heading", { level: 1, name: TEAM })).toBeVisible();
    await expect(admin.getByText("Fútbol 8 · 2 × 30 min")).toBeVisible();
    await expect(admin.getByRole("status")).toHaveText("Creado correctamente.");
    await expect(admin.getByText("Este equipo todavía no tiene entrenadores.")).toBeVisible();
    teamUrl = admin.url();
  });

  test("creates a coach and refuses a duplicate email in any letter case (S-CA-5)", async () => {
    await admin.goto("/admin/entrenadores/nuevo");
    await admin.getByLabel("Nombre", { exact: true }).fill(COACH.displayName);
    await admin.getByLabel("Correo").fill(COACH.email.toUpperCase());
    await admin.getByLabel("Contraseña inicial (mínimo 10 caracteres)").fill("short");
    await admin.getByRole("button", { name: "Crear entrenador" }).click();
    await expect(admin.getByRole("alert").filter({ hasText: "al menos 10 caracteres" })).toBeVisible();

    await admin.getByLabel("Contraseña inicial (mínimo 10 caracteres)").fill(COACH.password);
    await admin.getByRole("button", { name: "Crear entrenador" }).click();
    await expect(admin).toHaveURL(/\/admin\/entrenadores\?aviso=creado$/);
    await expect(admin.getByRole("status")).toHaveText("Creado correctamente.");
    const row = admin.getByRole("listitem").filter({ hasText: COACH.displayName });
    await expect(row).toContainText(COACH.email);
    await expect(row).not.toContainText("Desactivado");

    await admin.goto("/admin/entrenadores/nuevo");
    await admin.getByLabel("Nombre", { exact: true }).fill("Otra persona");
    await admin.getByLabel("Correo").fill(COACH.email);
    await admin.getByLabel("Contraseña inicial (mínimo 10 caracteres)").fill(COACH.password);
    await admin.getByRole("button", { name: "Crear entrenador" }).click();
    await expect(admin.getByRole("alert").filter({ hasText: "Ya existe una cuenta con ese correo." })).toBeVisible();
    await expect(admin.getByLabel("Nombre", { exact: true })).toHaveValue("Otra persona");

    await admin.goto("/admin/entrenadores");
    await admin.getByRole("link", { name: new RegExp(COACH.displayName) }).click();
    await expect(admin.getByRole("heading", { level: 1, name: COACH.displayName })).toBeVisible();
    coachUrl = admin.url();
  });

  test("the admin reaches the admin area from the entry link on my teams (S8, S11)", async () => {
    await admin.goto("/equipos");
    await admin.getByRole("link", { name: "Administración" }).click();

    await expect(admin).toHaveURL(/\/admin\/equipos$/);
  });

  test("assigns the coach to the team and the coach then sees only that team (S-CA-16)", async () => {
    await admin.goto(teamUrl);
    await admin.getByRole("listitem").filter({ hasText: COACH.displayName }).getByRole("button", { name: "Añadir" }).click();
    const members = admin.getByRole("list", { name: "Entrenadores del equipo" });
    await expect(members.getByText(COACH.displayName)).toBeVisible();

    await signIn(coach, COACH);
    await expect(coach).toHaveURL(/\/equipos$/);
    await expect(coach.getByText(TEAM, { exact: true })).toBeVisible();
    await expect(coach.getByText("Fútbol 8 · 2 × 30 min")).toBeVisible();
    await expect(coach.getByText(TEAM_NAME)).toHaveCount(0);
  });

  test("resets the password: the old one stops working and open sessions end (S-CA-6)", async () => {
    await admin.goto(coachUrl);
    await admin.getByLabel("Nueva contraseña (mínimo 10 caracteres)").fill("short");
    await admin.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(admin.getByRole("alert").filter({ hasText: "al menos 10 caracteres" })).toBeVisible();

    await admin.getByLabel("Nueva contraseña (mínimo 10 caracteres)").fill(NEW_PASSWORD);
    await admin.getByRole("button", { name: "Cambiar contraseña" }).click();
    await expect(admin.getByRole("status")).toContainText("Contraseña cambiada.");

    // The coach was signed in with the old password: that session is gone.
    await coach.goto("/equipos");
    await expect(coach).toHaveURL(/\/entrar/);

    const fresh = await newPage(coach.context().browser()!, test.info().project.use.baseURL as string);
    await signIn(fresh, { email: COACH.email, password: COACH.password });
    await expect(fresh.getByText(GENERIC_ERROR)).toBeVisible();
    await signIn(fresh, { email: COACH.email, password: NEW_PASSWORD });
    await expect(fresh).toHaveURL(/\/equipos$/);
    await expect(fresh.getByText(TEAM, { exact: true })).toBeVisible();
    await fresh.context().close();
  });

  test("removes the coach from the team: access ends at once and the account stays (S-CA-9)", async () => {
    await signIn(coach, { email: COACH.email, password: NEW_PASSWORD });
    await expect(coach.getByText(TEAM, { exact: true })).toBeVisible();

    await admin.goto(teamUrl);
    await admin.getByRole("list", { name: "Entrenadores del equipo" }).getByRole("button", { name: "Quitar" }).click();
    await expect(admin.getByText("Este equipo todavía no tiene entrenadores.")).toBeVisible();

    await coach.goto("/equipos");
    await expect(coach.getByText("Todavía no tienes equipos")).toBeVisible();
    await expect(coach.getByText(TEAM, { exact: true })).toHaveCount(0);
  });

  test("deactivates the coach: no sign-in, no refresh, data kept; reactivating restores access (S-CA-10)", async () => {
    await admin.goto(teamUrl);
    await admin.getByRole("listitem").filter({ hasText: COACH.displayName }).getByRole("button", { name: "Añadir" }).click();
    await expect(admin.getByRole("list", { name: "Entrenadores del equipo" }).getByText(COACH.displayName)).toBeVisible();

    await admin.goto(coachUrl);
    await admin.getByRole("button", { name: "Desactivar cuenta" }).click();
    await expect(admin.getByRole("status")).toHaveText("Cuenta desactivada. Ya no puede entrar.");
    await expect(admin.getByText("Desactivado", { exact: true })).toBeVisible();
    await expect(admin.getByRole("button", { name: "Reactivar cuenta" })).toBeVisible();

    await admin.goto("/admin/entrenadores");
    await expect(admin.getByRole("listitem").filter({ hasText: COACH.displayName })).toContainText("Desactivado");

    // The coach's open session cannot be used any more...
    await coach.goto("/equipos");
    await expect(coach).toHaveURL(/\/entrar/);
    // ...a new sign-in fails with the same generic error...
    await signIn(coach, { email: COACH.email, password: NEW_PASSWORD });
    await expect(coach.getByText(GENERIC_ERROR)).toBeVisible();

    // ...and nothing was deleted.
    const client = adminClient(localEnv());
    const { data } = await client.auth.admin.listUsers({ perPage: 1000 });
    const id = data.users.find((user) => user.email === COACH.email)?.id as string;
    expect((await client.from("profiles").select("display_name").eq("user_id", id).single()).data?.display_name).toBe(COACH.displayName);
    expect((await client.from("memberships").select("team_id").eq("user_id", id)).data).toHaveLength(1);

    await admin.goto(coachUrl);
    await admin.getByRole("button", { name: "Reactivar cuenta" }).click();
    await expect(admin.getByRole("status")).toHaveText("Cuenta reactivada.");
    await expect(admin.getByRole("button", { name: "Desactivar cuenta" })).toBeVisible();

    // A fresh browser: the old one still holds a session that works again now that the ban is lifted.
    const returning = await newPage(coach.context().browser()!, test.info().project.use.baseURL as string);
    await signIn(returning, { email: COACH.email, password: NEW_PASSWORD });
    await expect(returning).toHaveURL(/\/equipos$/);
    await expect(returning.getByText(TEAM, { exact: true })).toBeVisible();
    await returning.context().close();
  });

  test("the admin cannot be deactivated or have a password reset from the screens", async () => {
    await admin.goto("/admin/entrenadores");
    await admin.getByRole("listitem").filter({ hasText: ADMIN_ACCOUNT.displayName }).click();

    await expect(admin.getByText("Administrador", { exact: true })).toBeVisible();
    await expect(admin.getByText("Las cuentas de administrador no se pueden cambiar desde aquí.")).toBeVisible();
    await expect(admin.getByRole("button", { name: "Desactivar cuenta" })).toHaveCount(0);
    await expect(admin.getByRole("button", { name: "Cambiar contraseña" })).toHaveCount(0);
  });
});

