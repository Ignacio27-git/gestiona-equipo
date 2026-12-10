import "server-only";

import type { CoachAccount, CoachAccounts } from "@/application/access/admin-ports";
import { err, ok } from "@/domain/shared/result";

interface AuthFailure {
  status?: number;
  code?: string;
}

export interface AdminUser {
  id: string;
  email?: string;
  /** ISO timestamp while the account is banned; absent or null otherwise. */
  banned_until?: string | null;
  user_metadata?: Record<string, unknown> | null;
}

type AuthResult<T> = Promise<{ data: T; error: AuthFailure | null }>;

/** The slice of the secret-key client the accounts adapter uses (`auth.admin.*` only). */
export interface AdminAuthClient {
  auth: {
    admin: {
      createUser(attributes: {
        email: string;
        password: string;
        email_confirm: true;
        user_metadata: { display_name: string };
      }): AuthResult<{ user: AdminUser | null }>;
      getUserById(id: string): AuthResult<{ user: AdminUser | null }>;
      listUsers(params: { page: number; perPage: number }): AuthResult<{ users: AdminUser[] }>;
      updateUserById(
        id: string,
        attributes: { password: string } | { ban_duration: string },
      ): AuthResult<{ user: AdminUser | null }>;
    };
  };
}

type Rows = PromiseLike<{ data: unknown; error: unknown }>;

/** The slice of the admin's own session client (RLS applies): profile names and who the admins are. */
export interface AccountsDataClient {
  from(table: "profiles"): {
    select(columns: "user_id,display_name"): Rows & { eq(column: "user_id", value: string): Rows };
  };
  rpc(fn: "club_admin_ids"): Rows;
}

export interface CoachAccountsDeps {
  /** Lazy, so a request that never reaches this adapter never builds the secret-key client. */
  readonly admin: () => AdminAuthClient;
  readonly data: AccountsDataClient;
  readonly now?: () => number;
  readonly pageSize?: number;
}

const DEFAULT_PAGE_SIZE = 200;
const MAX_PAGES = 50;
/** Supabase has no "forever" ban: 100 years is the documented way to deactivate (phase 0). */
const DEACTIVATE = "876000h";
const REACTIVATE = "none";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function profileNames(rows: unknown): Map<string, string> {
  const names = new Map<string, string>();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (isRecord(row) && typeof row.user_id === "string" && typeof row.display_name === "string") {
      names.set(row.user_id, row.display_name);
    }
  }
  return names;
}

export function createCoachAccounts(deps: CoachAccountsDeps): CoachAccounts {
  const now = deps.now ?? Date.now;

  function toAccount(user: AdminUser, names: Map<string, string>, adminIds: Set<string>): CoachAccount {
    const email = user.email ?? "";
    const metaName = user.user_metadata?.display_name;
    const banned = typeof user.banned_until === "string" && Date.parse(user.banned_until) > now();
    return {
      userId: user.id,
      email,
      displayName: names.get(user.id) ?? (typeof metaName === "string" && metaName !== "" ? metaName : email),
      active: !banned,
      isAdmin: adminIds.has(user.id),
    };
  }

  // Fails closed: if the admin list cannot be read, nothing may be treated as "not an admin".
  async function loadAdminIds(): Promise<Set<string>> {
    const { data, error } = await deps.data.rpc("club_admin_ids");
    if (error || !Array.isArray(data)) throw new Error("Could not load the admin list");
    return new Set(data.filter((id): id is string => typeof id === "string"));
  }

  async function loadNames(userId?: string): Promise<Map<string, string>> {
    const query = deps.data.from("profiles").select("user_id,display_name");
    const { data, error } = userId === undefined ? await query : await query.eq("user_id", userId);
    if (error) throw new Error("Could not load profiles");
    return profileNames(data);
  }

  return {
    async list() {
      const pageSize = deps.pageSize ?? DEFAULT_PAGE_SIZE;
      const users: AdminUser[] = [];
      for (let page = 1; page <= MAX_PAGES; page += 1) {
        const { data, error } = await deps.admin().auth.admin.listUsers({ page, perPage: pageSize });
        if (error) throw new Error("Could not load the accounts");
        users.push(...data.users);
        if (data.users.length < pageSize) break;
      }
      const [names, adminIds] = await Promise.all([loadNames(), loadAdminIds()]);
      return users.map((user) => toAccount(user, names, adminIds));
    },

    async get(userId) {
      const { data, error } = await deps.admin().auth.admin.getUserById(userId);
      if (error) {
        if (error.status === 404 || error.code === "user_not_found") return null;
        throw new Error("Could not load the account");
      }
      if (!data.user) return null;
      const [names, adminIds] = await Promise.all([loadNames(userId), loadAdminIds()]);
      return toAccount(data.user, names, adminIds);
    },

    async create(input) {
      const { data, error } = await deps.admin().auth.admin.createUser({
        email: input.email,
        password: input.password,
        email_confirm: true,
        user_metadata: { display_name: input.displayName },
      });
      if (error) {
        if (error.code === "email_exists") return err("email-taken");
        // The backend message is dropped on purpose: it could echo request details.
        throw new Error("Could not create the account");
      }
      if (!data.user) throw new Error("Could not create the account");
      return ok({
        userId: data.user.id,
        email: data.user.email ?? input.email,
        displayName: input.displayName,
        active: true,
        isAdmin: false,
      });
    },

    async setPassword(userId, password) {
      const { error } = await deps.admin().auth.admin.updateUserById(userId, { password });
      if (error) throw new Error("Could not update the password");
    },

    async setActive(userId, active) {
      const { error } = await deps.admin().auth.admin.updateUserById(userId, {
        ban_duration: active ? REACTIVATE : DEACTIVATE,
      });
      if (error) throw new Error("Could not change the account status");
    },
  };
}
