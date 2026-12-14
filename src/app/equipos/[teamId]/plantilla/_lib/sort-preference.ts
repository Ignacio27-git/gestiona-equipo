import { cookies } from "next/headers";

import type { SortMode } from "@/application/team/presentation";

/** The order of the squad last chosen on this device: a cookie read on the server, never stored on the account. */
export const SORT_COOKIE = "squad-sort";

/** URL and cookie values for each sort mode (the Spanish words the coach sees in the address bar). */
const CODES: Record<SortMode, string> = {
  manual: "manual",
  position: "posicion",
  "position-desc": "posicion-desc",
  number: "dorsal",
};

export function sortCode(mode: SortMode): string {
  return CODES[mode];
}

export function sortFromCode(code: unknown): SortMode | null {
  if (typeof code !== "string") return null;
  const found = (Object.entries(CODES) as [SortMode, string][]).find(([, value]) => value === code);
  return found === undefined ? null : found[0];
}

/** `?orden=` wins, then what this device remembers, then the manual order. Unknown values are ignored. */
export async function readSortPreference(param: unknown): Promise<SortMode> {
  const fromUrl = sortFromCode(param);
  if (fromUrl !== null) return fromUrl;
  const remembered = (await cookies()).get(SORT_COOKIE)?.value;
  return sortFromCode(remembered) ?? "manual";
}
