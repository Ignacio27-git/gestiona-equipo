export type Theme = "auto" | "light" | "dark";

const THEMES: readonly Theme[] = ["auto", "light", "dark"];

/** `?theme=` value to a theme; anything unknown (or repeated) is `auto`. */
export function parseTheme(value: string | string[] | undefined): Theme {
  return THEMES.find((theme) => theme === value) ?? "auto";
}

export function nextTheme(theme: Theme): Theme {
  return THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length] as Theme;
}

export const THEME_LABEL: Record<Theme, string> = {
  auto: "automático",
  light: "claro",
  dark: "oscuro",
};
