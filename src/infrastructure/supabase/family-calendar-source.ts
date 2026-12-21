import "server-only";

import type { FamilyCalendarData, FamilyCalendarSource, FamilyMatch } from "@/application/family/ports";

import type { AnonClient } from "./anon-client";

const MALFORMED = "Malformed family calendar";

function text(value: unknown): string {
  if (typeof value !== "string") throw new Error(MALFORMED);
  return value;
}

function textOrNull(value: unknown): string | null {
  return value === null ? null : text(value);
}

function instantOrNull(value: unknown): number | null {
  if (value === null) return null;
  const instant = Date.parse(text(value));
  if (Number.isNaN(instant)) throw new Error(MALFORMED);
  return instant;
}

function roundOrNull(value: unknown): number | null {
  if (value === null) return null;
  if (typeof value !== "number" || !Number.isInteger(value)) throw new Error(MALFORMED);
  return value;
}

/** The database's own position is the id, zero-padded so that the domain's text tie-break keeps that order. */
const ordinal = (index: number): string => String(index).padStart(6, "0");

function toMatch(raw: unknown, index: number): FamilyMatch {
  if (typeof raw !== "object" || raw === null) throw new Error(MALFORMED);
  const row = raw as Record<string, unknown>;
  if (typeof row.is_home !== "boolean") throw new Error(MALFORMED);
  return {
    id: ordinal(index),
    date: text(row.match_date),
    kickoffAt: instantOrNull(row.kickoff_at),
    opponent: text(row.opponent),
    isHome: row.is_home,
    round: roundOrNull(row.round),
    competition: textOrNull(row.competition),
  };
}

/**
 * Reads a family calendar through the single anon-callable RPC `family_calendar` (FC-2). The RPC answers null for
 * any hash that is malformed, unknown, rotated or deleted. A failing call throws a generic error: an outage must
 * never look like a revoked link, and nothing from the backend is echoed.
 */
export function createFamilyCalendarSource(client: AnonClient): FamilyCalendarSource {
  return {
    async read(tokenHash) {
      const { data, error } = await client.rpc("family_calendar", { p_token_hash: tokenHash });
      if (error) throw new Error("Could not load the family calendar");
      if (data === null || data === undefined) return null;
      if (typeof data !== "object") throw new Error(MALFORMED);
      const document = data as Record<string, unknown>;
      if (!Array.isArray(document.matches)) throw new Error(MALFORMED);
      const calendar: FamilyCalendarData = {
        teamName: text(document.team_name),
        matches: document.matches.map(toMatch),
      };
      return calendar;
    },
  };
}
