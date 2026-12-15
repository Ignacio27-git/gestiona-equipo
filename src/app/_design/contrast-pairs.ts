/**
 * Contrast manifest (WCAG 2.x). Every pair is asserted for BOTH themes by
 * `src/app/globals.contrast.test.ts`.
 * - 4.5: normal text.
 * - 3: large text (>= 24px, or >= 18.66px bold) and non-text UI (icons, control
 *   outlines, focus indicators, state markers).
 *
 * `fg` and `bg` are token names without the leading `--`. A `scope` overrides
 * tokens for that pair (the focus ring turns white on the felt pitch).
 *
 * Deliberately NOT listed: the red/blue ring of a bench magnet in the dark
 * theme (3.50:1 red, 2.70:1 goalkeeper blue; only the blue stays under 3). It is a supporting cue; the dorsal, the section heading
 * and the visible "PT" mark identify the role (confirmed decision 4).
 */
export type ContrastPair = {
  fg: string;
  bg: string;
  min: 4.5 | 3;
  use: string;
  scope?: Readonly<Record<string, string>>;
};

const FOCUS_ON_FELT = { focus: "on-felt" } as const;

export const CONTRAST_PAIRS: readonly ContrastPair[] = [
  // Text
  { fg: "ink", bg: "board", min: 4.5, use: "body text on the page" },
  { fg: "ink", bg: "board-2", min: 4.5, use: "text on the bench tray" },
  { fg: "ink-2", bg: "board", min: 4.5, use: "secondary text on the page" },
  { fg: "ink-2", bg: "board-2", min: 4.5, use: "secondary text on the bench tray" },
  { fg: "on-primary", bg: "primary", min: 4.5, use: "text on command surfaces" },
  { fg: "on-felt", bg: "felt", min: 4.5, use: "player names on the pitch" },
  { fg: "on-felt", bg: "felt-2", min: 4.5, use: "player names on the pitch (second felt tone)" },
  { fg: "on-magnet", bg: "magnet", min: 4.5, use: "dorsal and minutes inside a magnet" },
  { fg: "on-magnet", bg: "magnet-gk", min: 4.5, use: "dorsal and minutes inside the goalkeeper magnet" },
  { fg: "on-marker", bg: "marker", min: 4.5, use: "delta text on the owed marker" },
  // Large text: magnet minutes are 19px / 800 (>= 18.66px bold)
  { fg: "on-magnet", bg: "magnet", min: 3, use: "magnet minutes as large text" },
  { fg: "on-magnet", bg: "magnet-gk", min: 3, use: "goalkeeper magnet minutes as large text" },
  // Focus indicator against every adjacent surface
  { fg: "focus", bg: "board", min: 3, use: "focus ring on the page" },
  { fg: "focus", bg: "board-2", min: 3, use: "focus ring on the bench tray" },
  { fg: "focus", bg: "felt", min: 3, use: "focus ring on the pitch (white scope)", scope: FOCUS_ON_FELT },
  { fg: "focus", bg: "felt-2", min: 3, use: "focus ring on the pitch, second tone (white scope)", scope: FOCUS_ON_FELT },
  { fg: "focus", bg: "magnet", min: 3, use: "focus ring against a pitch magnet (white scope)", scope: FOCUS_ON_FELT },
  { fg: "focus", bg: "magnet-gk", min: 3, use: "focus ring against the goalkeeper magnet (white scope)", scope: FOCUS_ON_FELT },
  // Control outlines
  { fg: "line-strong", bg: "board", min: 3, use: "control outline on the page" },
  { fg: "line-strong", bg: "board-2", min: 3, use: "control outline on the bench tray" },
  // State markers and icons
  { fg: "ink", bg: "board", min: 3, use: "icons and selected double ring" },
  { fg: "ink", bg: "board-2", min: 3, use: "armed outline on the bench tray surface" },
  { fg: "marker", bg: "felt", min: 3, use: "owed ring around a pitch magnet" },
  { fg: "on-felt", bg: "felt", min: 3, use: "owed dashed outline on the pitch" },
];
