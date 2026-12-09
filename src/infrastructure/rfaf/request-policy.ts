// Fixed politeness rules for talking to the RFAF site (D-06). Changing a value is a decision.

/** Minimum time between the start of two consecutive requests. */
export const MIN_INTERVAL_MS = 3000;

/** Hard cap of requests per import; the next one aborts without being sent. */
export const MAX_REQUESTS = 15;

/** The only host the client may talk to, over https. */
export const ALLOWED_HOST = "www.rfaf.es";

const APP_NAME = "gestiona-equipo";
const APP_VERSION = "0.1";

/** Honest User-Agent: names the app, says it is a bot and gives a way to reach the club. */
export function buildUserAgent(contact: string): string {
  return `${APP_NAME}/${APP_VERSION} (${contact.trim()}) automated-client`;
}
