"use client";

import { useState } from "react";

import { nextTheme, THEME_LABEL, type Theme } from "@/app/muestrario/_lib/theme";

type ThemeScopeProps = {
  initial: Theme;
  children: React.ReactNode;
};

/**
 * Scopes the theme to a wrapper instead of <html>: the server renders the
 * right attribute (no flash, no inline script). `auto` removes the attribute
 * so the OS scheme applies. Nothing is persisted.
 */
export function ThemeScope({ initial, children }: ThemeScopeProps) {
  const [theme, setTheme] = useState<Theme>(initial);

  return (
    <div
      data-testid="theme-scope"
      data-theme={theme === "auto" ? undefined : theme}
      className="min-h-dvh bg-board text-ink"
    >
      <div className="mx-auto max-w-[1240px] px-3 pt-[calc(12px+env(safe-area-inset-top))] pb-[calc(24px+env(safe-area-inset-bottom))]">
        <p className="mb-6">
          <button
            type="button"
            onClick={() => setTheme(nextTheme(theme))}
            className="inline-flex min-h-12 items-center rounded-md px-3.5 font-bold shadow-[inset_0_0_0_2px_var(--line-strong)]"
          >
            {`Tema: ${THEME_LABEL[theme]}`}
          </button>
        </p>
        {children}
      </div>
    </div>
  );
}
