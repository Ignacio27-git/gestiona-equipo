import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const local = vi.hoisted(() => ({ purgeSettled: vi.fn() }));
vi.mock("@/app/_local-store/pending-events", () => local);

import { SettledMatchesPurge } from "@/app/_pwa/SettledMatchesPurge";

beforeEach(() => {
  local.purgeSettled.mockReset().mockResolvedValue(undefined);
});

describe("SettledMatchesPurge (ES-10)", () => {
  it("purges the other settled matches once, excluding the mounted match, and renders nothing", () => {
    const { container } = render(<SettledMatchesPurge matchId="m1" />);
    expect(local.purgeSettled).toHaveBeenCalledTimes(1);
    expect(local.purgeSettled).toHaveBeenCalledWith("m1");
    expect(container).toBeEmptyDOMElement();
  });

  it("excludes whichever match it is mounted on", () => {
    render(<SettledMatchesPurge matchId="m7" />);
    expect(local.purgeSettled).toHaveBeenCalledWith("m7");
  });

  it("does not purge again when it re-renders for the same match", () => {
    const { rerender } = render(<SettledMatchesPurge matchId="m1" />);
    rerender(<SettledMatchesPurge matchId="m1" />);
    expect(local.purgeSettled).toHaveBeenCalledTimes(1);
  });

  it("swallows a failing purge: housekeeping never breaks the console", () => {
    local.purgeSettled.mockRejectedValue(new Error("blocked"));
    expect(() => render(<SettledMatchesPurge matchId="m1" />)).not.toThrow();
  });
});
