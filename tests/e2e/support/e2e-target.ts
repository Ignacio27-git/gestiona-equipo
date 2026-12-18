export const LOCAL_PORT = 3100;

/** Second local server, always started with a blank RFAF_CONTACT, for the RFAF onboarding spec (step 3.1). */
export const RFAF_UNCONFIGURED_PORT = 3101;

export type E2eTarget = { baseURL: string; remote: boolean };

/**
 * Decides which server Playwright talks to. `BASE_URL` unset means the local
 * build; a defined-but-empty value is an error so an unset GitHub variable can
 * never turn a remote smoke run into a silent local (false green) one.
 */
export function resolveE2eTarget(env: Record<string, string | undefined>): E2eTarget {
  const raw = env.BASE_URL;
  if (raw === undefined) return { baseURL: `http://localhost:${LOCAL_PORT}`, remote: false };

  const value = raw.trim();
  if (value === "") throw new Error("BASE_URL is set but empty; refusing to fall back to a local server.");

  const schemeMatch = /^([a-z][a-z0-9+.-]*):\/\//i.exec(value);
  if (schemeMatch && !/^https?$/i.test(schemeMatch[1] as string)) {
    throw new Error(`BASE_URL has an unsupported scheme "${schemeMatch[1]}"; use http or https.`);
  }
  const withScheme = schemeMatch ? value : `https://${value}`;
  return { baseURL: withScheme.replace(/\/+$/, ""), remote: true };
}
