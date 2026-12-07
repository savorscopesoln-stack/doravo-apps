/* Window size and place, remembered between runs (1.3.0). Pure functions, tested in test/window-state.test.js.
   A window saved on a second screen that is no longer plugged in, or partly off the screen, comes back
   where it can be seen instead of opening out of sight. */
"use strict";

const DEFAULT = { width: 1280, height: 820 };
const MIN = { width: 360, height: 480 };
const ZOOM_MIN = -3, ZOOM_MAX = 4;

const num = (v) => (typeof v === "number" && Number.isFinite(v) ? Math.round(v) : undefined);

/** How much of rectangle a lies inside rectangle b (pixels across and down). */
function overlap(a, b) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return { w: Math.max(0, w), h: Math.max(0, h) };
}

/**
 * saved: what window-state.json holds; displays: screen.getAllDisplays() (each with workArea).
 * Returns { width, height, x?, y? }: no x/y means "let Windows centre it".
 */
function fitBounds(saved, displays) {
  const s = saved || {};
  const areas = (displays || []).map((d) => d && d.workArea).filter(Boolean);
  const primary = areas[0] || { x: 0, y: 0, width: DEFAULT.width, height: DEFAULT.height };
  let width = Math.max(MIN.width, num(s.width) || DEFAULT.width);
  let height = Math.max(MIN.height, num(s.height) || DEFAULT.height);
  const x = num(s.x), y = num(s.y);
  if (x !== undefined && y !== undefined) {
    const win = { x, y, width, height };
    // keep the place if a good part of the window (and its title bar) is on some screen
    const home = areas.find((a) => { const o = overlap(win, a); return o.w >= 160 && o.h >= 100 && y >= a.y - 8 && y < a.y + a.height - 40; });
    if (home) return { x, y, width: Math.min(width, home.width), height: Math.min(height, home.height) };
  }
  width = Math.min(width, primary.width);
  height = Math.min(height, primary.height);
  return { width, height };
}

/** A zoom level from the file, kept in range (0 = 100%). */
function zoomLevel(saved) {
  const z = saved && typeof saved.zoom === "number" && Number.isFinite(saved.zoom) ? saved.zoom : 0;
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, Math.round(z * 2) / 2));
}

/** Electron zoom level -> the percentage people know (0 -> 100%, 1 -> 120%). */
const zoomPercent = (level) => Math.round(Math.pow(1.2, level) * 100);

module.exports = { fitBounds, zoomLevel, zoomPercent, overlap, DEFAULT, MIN, ZOOM_MIN, ZOOM_MAX };
