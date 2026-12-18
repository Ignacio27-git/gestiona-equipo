import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("react-dom", async (importOriginal) => ({ ...(await importOriginal<typeof import("react-dom")>()), preload: vi.fn() }));
vi.mock("@/app/_pwa/PwaRegistrar", () => ({ PwaRegistrar: () => <i data-pwa-registrar="" /> }));

import RootLayout from "@/app/layout";

const render = () => renderToStaticMarkup(<RootLayout params={Promise.resolve({})}>{<p>content</p>}</RootLayout>);

describe("root layout", () => {
  it("mounts the service worker registrar once, beside the page content", () => {
    const html = render();
    expect(html.match(/data-pwa-registrar/g)).toHaveLength(1);
    expect(html).toContain("<p>content</p>");
  });

  it("offers no install button or banner of its own", () => {
    expect(render()).not.toMatch(/instalar/i);
  });
});
