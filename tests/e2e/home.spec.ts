import { expect, test } from "@playwright/test";

// Next 16 `redirects` with `permanent: false` answers 307 and passes the query string through to the destination
// (docs: next.config.js > redirects). The request is not followed, so the check never depends on Supabase.
test("the root path redirects temporarily to my teams", { tag: "@smoke" }, async ({ request }) => {
  const response = await request.get("/", { maxRedirects: 0 });

  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toMatch(/\/equipos$/);
});

test("the root redirect keeps the query string", { tag: "@smoke" }, async ({ request }) => {
  const response = await request.get("/?a=1", { maxRedirects: 0 });

  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toMatch(/\/equipos\?a=1$/);
});
