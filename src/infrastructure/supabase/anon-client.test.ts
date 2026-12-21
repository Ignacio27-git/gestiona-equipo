import { beforeEach, describe, expect, it, vi } from "vitest";

const { createClient } = vi.hoisted(() => ({ createClient: vi.fn(() => ({ rpc: vi.fn() })) }));
vi.mock("@supabase/supabase-js", () => ({ createClient }));

import { createAnonClient } from "@/infrastructure/supabase/anon-client";

const ENV = { url: "http://127.0.0.1:54321", publishableKey: "sb_publishable_unit_test_value" };

describe("createAnonClient", () => {
  beforeEach(() => createClient.mockClear());

  it("is built with the publishable key and no session of any kind (FC-1)", () => {
    createAnonClient(ENV);

    expect(createClient).toHaveBeenCalledWith(ENV.url, ENV.publishableKey, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    });
  });

  it("builds a new client on every call so no state is shared between requests", () => {
    const first = createAnonClient(ENV);
    const second = createAnonClient(ENV);

    expect(createClient).toHaveBeenCalledTimes(2);
    expect(first).not.toBe(second);
  });
});
