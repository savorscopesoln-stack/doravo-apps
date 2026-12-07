import React from "react";
import { Sun, Moon } from "lucide-react";
import { useTheme } from "../context/ThemeContext";

/* =========================================================================
   <ThemeToggle style /> — small, accessible light/dark toggle.
   Reads/writes the app-wide ThemeContext — no local theme state here.

   Was: already plain; hover and keyboard focus gave no feedback and the icon
   swapped abruptly.
   Now: the dashboard's icon-button look (36px, 1px outline, radius 10) with a
   hover state, a visible focus ring and a short sun/moon cross-fade. The
   `theme-toggle-btn` class is kept in case other CSS targets it, and `style`
   still overrides anything.

   Props (unchanged): style.
========================================================================= */

const CSS = `
.theme-toggle-btn { position: relative; width: 36px; height: 36px; flex-shrink: 0; display: inline-grid; place-items: center; padding: 0;
  border: 1px solid var(--border); border-radius: 10px; background: var(--card); color: var(--text-secondary); cursor: pointer;
  transition: background-color .15s ease, color .15s ease, border-color .15s ease; }
.theme-toggle-btn:hover { background: var(--hover, var(--bg)); color: var(--text); border-color: var(--border-strong, var(--border)); }
.theme-toggle-btn:focus-visible { outline: 2px solid var(--primary); outline-offset: 2px; }
.theme-toggle-btn .tt-icon { grid-area: 1 / 1; display: inline-flex; transition: opacity .2s ease, transform .25s ease; }
.theme-toggle-btn .tt-icon[data-on="false"] { opacity: 0; transform: rotate(-45deg) scale(.6); }
@media (prefers-reduced-motion: reduce) { .theme-toggle-btn .tt-icon { transition: none; } }
`;

export default function ThemeToggle({ style }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={isDark}
      title={label}
      className="theme-toggle-btn"
      style={style}
    >
      <style>{CSS}</style>
      <span className="tt-icon" data-on={String(!isDark)} aria-hidden="true"><Moon size={16} strokeWidth={2} /></span>
      <span className="tt-icon" data-on={String(isDark)} aria-hidden="true"><Sun size={16} strokeWidth={2} /></span>
    </button>
  );
}
