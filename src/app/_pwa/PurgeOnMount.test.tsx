import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const client = vi.hoisted(() => ({ purgePrivateCaches: vi.fn() }));
vi.mock("@/app/_pwa/sw-client", () => client);

import { PurgeOnMount } from "@/app/_pwa/PurgeOnMount";

beforeEach(() => {
  client.purgePrivateCaches.mockReset().mockResolvedValue(undefined);
});

describe("PurgeOnMount", () => {
  it("purges the personal caches once when it mounts and renders nothing", () => {
    const { container } = render(<PurgeOnMount />);
    expect(client.purgePrivateCaches).toHaveBeenCalledTimes(1);
    expect(container).toBeEmptyDOMElement();
  });
});
