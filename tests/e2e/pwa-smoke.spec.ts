import { expect, test } from "@playwright/test";

// Request-only checks of the public PWA files: nothing here needs a browser session, a database or a login.
const ICONS = [
  { path: "/icons/icon-192.png", size: 192 },
  { path: "/icons/icon-512.png", size: 512 },
  { path: "/icons/icon-maskable-512.png", size: 512 },
  { path: "/icons/apple-touch-icon.png", size: 180 },
] as const;

test("the manifest is public and describes the standalone app @smoke", async ({ request }) => {
  const response = await request.get("/manifest.webmanifest", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const manifest = await response.json();
  expect(manifest).toMatchObject({ name: "Gestiona Equipo", start_url: "/equipos", display: "standalone", lang: "es" });
  expect(manifest).not.toHaveProperty("orientation");
});

test("the service worker script is served fresh, as JavaScript, for the whole origin @smoke", async ({ request }) => {
  const response = await request.get("/sw.js", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  const headers = response.headers();
  expect(headers["content-type"]).toBe("application/javascript; charset=utf-8");
  expect(headers["cache-control"]).toBe("no-cache, no-store, must-revalidate");
  expect(headers["service-worker-allowed"]).toBe("/");
});

test("the offline page is public and self-contained @smoke", async ({ request }) => {
  const response = await request.get("/offline.html", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.text()).toContain("Sin conexión");
});

for (const icon of ICONS) {
  test(`${icon.path} is a public PNG @smoke`, async ({ request }) => {
    const response = await request.get(icon.path, { maxRedirects: 0 });
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("image/png");
    const body = await response.body();
    expect(body.readUInt32BE(16)).toBe(icon.size);
    expect(body.readUInt32BE(20)).toBe(icon.size);
  });
}
