// @vitest-environment node
import { describe, expect, test, vi } from "vitest";

import { adminBootstrapSql, DB_CONTAINER, grantClubAdmin } from "../e2e/support/admin-bootstrap";

const ID = "11111111-1111-1111-1111-111111111111";

describe("adminBootstrapSql", () => {
  test("is the documented one-off insert into app_private.club_admins for one user id", () => {
    expect(adminBootstrapSql(ID)).toBe(
      `insert into app_private.club_admins (user_id) values ('${ID}') on conflict (user_id) do nothing;`,
    );
  });

  test("refuses anything that is not a uuid, so no value can break out of the statement", () => {
    for (const bad of ["", "x", `${ID}'; drop table public.teams; --`, `${ID} `, "1111"]) {
      expect(() => adminBootstrapSql(bad)).toThrow("Not a user id");
    }
  });
});

describe("grantClubAdmin", () => {
  test("runs the statement through psql inside the local database container, failing loudly on SQL errors", () => {
    const run = vi.fn();

    grantClubAdmin(ID, run);

    expect(DB_CONTAINER).toBe("supabase_db_gestiona-equipo");
    expect(run).toHaveBeenCalledWith("docker", [
      "exec",
      "supabase_db_gestiona-equipo",
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      adminBootstrapSql(ID),
    ]);
  });
});
