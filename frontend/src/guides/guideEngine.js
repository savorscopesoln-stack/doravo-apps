/* =========================================================================
   INTERACTIVE GUIDES — finding things on the live screen (update 11)

   A guide step names what to point at the way a person would describe it, not with brittle
   CSS: "the tab called New admission", "the field labelled Full name", "the Save all button".
   Labels are matched case-insensitively: exact first, then "starts with", then "contains".
   So the guides keep working when a page gets a new layout, and a step whose thing is not on
   the screen (for example a button that only shows once there is data) just says where to
   look instead of breaking the guide.

   Target spec (all optional; the first that matches wins):
     { guide: "navbar-guides" }                 an element with data-guide="navbar-guides"
     { tab: "New admission" }                   a tab (role=tab)
     { button: "Admit student" }                a button or link (its text, aria-label or title)
     { field: "Full name" }                     an input / select / textarea by its label or placeholder
     { heading: "Exam mode" }                   a heading or panel title (the whole panel is outlined)
     { css: ".me-chip" }                        a CSS selector (first visible match)
     within: "Assessment" | "sidebar" | "navbar" | "main"   look only inside that panel / area
     last: true                                 the last matching button instead of the first
   Text may be a string or a list of alternatives (["Save all", "Save"]).

   Getting to a page is planned from moduleHubs.js, the same file the sidebar is built from:
   navPlan("admin", "/registration") -> { hub: "Students", tab: "Registration" }.
========================================================================= */
import { HUBS_BY_PORTAL, tabTarget } from "../moduleHubs.js";

export const norm = (s) => String(s || "").replace(/\s+/g, " ").replace(/[…]/g, "").trim().toLowerCase();
const list = (v) => (Array.isArray(v) ? v : v == null ? [] : [v]);

/* ---------------------------------------------------------------- visibility */
export function isShown(el) {
  if (!el || !el.isConnected) return false;
  if (el.closest("[inert], .dc-nav-pill, [aria-hidden='true'], .guide-ui")) return false;
  // a closed sidebar list: its pages are in the DOM but folded away
  const sub = el.closest(".dc-sub");
  if (sub && sub.getAttribute("data-open") === "false") return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;
  // off to the side: hidden (the phone sidebar while it is closed) unless it sits in a row that scrolls sideways
  // (a long tab row) - then it is scrolled into view when the guide points at it
  if ((r.right <= 0 || r.left >= window.innerWidth) && !sideScroller(el)) return false;
  let n = el;
  for (let i = 0; n && i < 12; i += 1, n = n.parentElement) {
    const s = getComputedStyle(n);
    if (s.display === "none" || s.visibility === "hidden" || Number(s.opacity) === 0) return false;
  }
  return true;
}

function sideScroller(el) {
  for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
    const ox = getComputedStyle(n).overflowX;
    if ((ox === "auto" || ox === "scroll") && n.scrollWidth > n.clientWidth + 1) {
      if (n.closest(".dc-sidebar")) return false;
      return true;
    }
  }
  return false;
}

/* ---------------------------------------------------------------- labels */
const ownText = (el) => norm(el.innerText || el.textContent || "");
const ariaText = (el) => norm(el.getAttribute("aria-label") || el.getAttribute("title") || "");

function fieldLabel(el) {
  const out = [];
  if (el.id) {
    try {
      const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      if (l) out.push(ownText(l));
    } catch { /* odd id */ }
  }
  const wrap = el.closest("label");
  if (wrap) out.push(ownText(wrap));
  const field = el.closest(".dc-field, .field, .form-group, [class*='field']");
  // only a wrapper around this one input (a grid of fields would lend its first label to all of them)
  if (field && field.querySelectorAll("input:not([type='hidden']), select, textarea").length === 1) {
    const l = field.querySelector("label, .dc-field-label, [class*='label']");
    if (l && l !== el) out.push(ownText(l));
  }
  // a label just before the input (common "label + input" pairs without for=)
  const prev = el.previousElementSibling;
  if (prev && /^(LABEL|SPAN|DIV|P)$/.test(prev.tagName) && (prev.innerText || "").length < 60) out.push(ownText(prev));
  if (el.getAttribute("aria-label")) out.push(norm(el.getAttribute("aria-label")));
  if (el.getAttribute("placeholder")) out.push(norm(el.getAttribute("placeholder")));
  if (el.getAttribute("name")) out.push(norm(el.getAttribute("name")));
  return out.filter(Boolean);
}

/* score how well `texts` (candidates on the element) match `want`: 3 exact, 2 starts with, 1 contains */
function score(texts, wants) {
  let best = 0;
  for (const w of wants) {
    const ww = norm(w);
    if (!ww) continue;
    for (const t of texts) {
      if (!t) continue;
      if (t === ww) return 3;
      if (t.startsWith(ww)) best = Math.max(best, 2);
      else if (ww.length > 3 && t.includes(ww)) best = Math.max(best, 1);
    }
  }
  return best;
}

function pick(cands, textsOf, wants, last = false) {
  let best = null, bestScore = 0;
  for (const el of cands) {
    if (!isShown(el)) continue;
    const s = score(textsOf(el), wants);
    // last: the last of equally good matches (e.g. a form's own "Create election" below the page's button)
    if (s > bestScore || (last && s > 0 && s === bestScore)) { best = el; bestScore = s; if (s === 3 && !last) break; }
  }
  return best;
}

/* ---------------------------------------------------------------- scopes */
const HEADINGS = "h1, h2, h3, h4, legend, .dc-panel-title, .dc-head-title, [class*='panel-title'], [class*='card-title']";
const PANELS = ".dc-panel, section, form, fieldset, [class*='panel'], [class*='card']";

function scopeFor(within) {
  if (!within) return document;
  const w = norm(within);
  if (w === "sidebar") return document.querySelector(".dc-sidebar") || document;
  if (w === "navbar") return document.querySelector(".app-navbar") || document;
  if (w === "main") return document.querySelector(".dc-main, main") || document;
  const head = pick([...document.querySelectorAll(HEADINGS)], (el) => [ownText(el)], [within]);
  if (!head) return null;
  return head.closest(PANELS) || head.parentElement?.parentElement || head.parentElement;
}

/* ---------------------------------------------------------------- find */
export function findTarget(spec) {
  if (!spec) return null;
  const root = scopeFor(spec.within);
  if (!root) return null;
  const all = (sel) => [...root.querySelectorAll(sel)];

  if (spec.guide) {
    const el = all(`[data-guide="${spec.guide}"]`).find(isShown);
    if (el) return el;
  }
  if (spec.tab) {
    const el = pick(all("[role='tab'], .dc-tab"), (e) => [ownText(e), ariaText(e)], list(spec.tab));
    if (el) return el;
  }
  if (spec.button) {
    const el = pick(all("button, [role='button'], a[href], .dc-fly-item"), (e) => [ownText(e), ariaText(e)], list(spec.button), !!spec.last);
    if (el) return el;
  }
  if (spec.field) {
    const el = pick(all("input:not([type='hidden']), select, textarea"), fieldLabel, list(spec.field));
    if (el) return el;
  }
  if (spec.heading) {
    const h = pick(all(HEADINGS), (e) => [ownText(e)], list(spec.heading));
    if (h) return spec.headingOnly ? h : (h.closest(PANELS) || h);
  }
  if (spec.css) {
    try {
      const el = all(spec.css).find(isShown);
      if (el) return el;
    } catch { /* bad selector */ }
  }
  if (spec.text) {
    const el = pick(all("button, a, [role='tab'], label, h1, h2, h3, h4, p, span, div"), (e) => [ownText(e)], list(spec.text));
    if (el) return el;
  }
  return null;
}

/* ---------------------------------------------------------------- getting to a page */
const lc = (s) => String(s || "").toLowerCase().replace(/\/+$/, "") || "/";

export function navPlan(portal, route) {
  const want = lc(String(route).split("?")[0]);
  for (const g of HUBS_BY_PORTAL[portal] || []) {
    for (const h of g.hubs) {
      const t = h.tabs.find((x) => lc(tabTarget(x)) === want);
      if (t) return { hub: h.label, tab: h.tabs.length > 1 ? t.label : null, route: tabTarget(t) };
    }
  }
  return null;
}

export const onRoute = (pathname, route) => lc(pathname) === lc(String(route).split("?")[0]);

/* ---------------------------------------------------------------- pages outside the menu (update 29)
   A pattern names a page the way App.jsx does: "/main-exams/:id", "/teacher/courses/:id/gradebook".
   ":x" matches any one part of the address, a final "*" matches one or more parts. */
export function matchPage(pathname, pattern) {
  if (!pattern) return false;
  const parts = (s) => String(s || "").split(/[?#]/)[0].toLowerCase().split("/").filter(Boolean);
  const a = parts(pathname), b = parts(pattern);
  for (let i = 0; i < b.length; i += 1) {
    if (b[i] === "*") return a.length > i;
    if (a[i] == null) return false;
    if (b[i].startsWith(":")) continue;
    if (a[i] !== b[i]) return false;
  }
  return a.length === b.length;
}

/* Step i can be skipped because the person is already where it leads: it is one of the guide's
   first "get there" steps ({ go } or a press with `open`) and the page one of those opens is open now.
   (A started-on-the-page guide then begins at the first thing to do on that page.) */
export function leadSkip(steps, i, pathname) {
  let k = 0;
  while (k < steps.length && (steps[k].go || steps[k].open)) k += 1;
  if (i >= k) return false;
  for (let j = i; j < k; j += 1) if (steps[j].open && matchPage(pathname, steps[j].open)) return true;
  return false;
}

/* the page a guide is about when it is outside the menu: the last page its first "get there" steps open */
function leadPage(steps) {
  let page = null;
  for (const s of steps) { if (!(s.go || s.open)) break; if (s.open) page = s.open; }
  return page;
}

/* is this guide about the page at `pathname`? (the Guides page's "For this page" list) */
export function guideCovers(g, pathname) {
  if (!pathname) return false;
  if (lc(g.route) === lc(pathname)) return true;
  const lead = leadPage(g.steps);
  return g.steps.some((s) => s.go && onRoute(pathname, s.go)) || (!!lead && matchPage(pathname, lead))
    || (g.pages || []).some((p) => matchPage(pathname, p));
}

/* can the guide start right on that page (instead of first walking there from the menu)? */
export const startsOn = (g, pathname) => !!pathname && ((g.steps[0]?.go && onRoute(pathname, g.steps[0].go)) || leadSkip(g.steps, 0, pathname));

/* What to press next to reach the page (the phone menu button, the module, then the page).
   Returns { el, label, why } or null when nothing in the sidebar can be seen. */
export function resolveNav(plan) {
  if (!plan) return null;
  const side = document.querySelector(".dc-sidebar");
  if (plan.tab) {
    const kid = pick([...document.querySelectorAll(".dc-sidebar .dc-sub-item, .dc-sidebar .dc-fly-item")], (e) => [ownText(e)], [plan.tab]);
    if (kid) return { el: kid, label: plan.tab, why: "page" };
  }
  const hub = side && pick([...side.querySelectorAll(".dc-nav-item")], (e) => [ownText(e), ariaText(e)], [plan.hub]);
  if (hub) return { el: hub, label: plan.hub, why: "hub" };
  const burger = [...document.querySelectorAll("button[aria-label='Open menu']")].find(isShown);
  if (burger) return { el: burger, label: "Menu", why: "menu" };
  return null;
}

/* ---------------------------------------------------------------- doing things (Show me) */
export function tap(el) {
  if (!el) return;
  if (typeof el.focus === "function") { try { el.focus({ preventScroll: true }); } catch { /* ignore */ } }
  el.click();
}

const nativeSetter = (el) => {
  const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype
    : el.tagName === "SELECT" ? window.HTMLSelectElement.prototype : window.HTMLInputElement.prototype;
  return Object.getOwnPropertyDescriptor(proto, "value")?.set;
};

/* set a value the way typing does, so React sees it */
export function setValue(el, value) {
  const set = nativeSetter(el);
  if (set) set.call(el, value); else el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

/* type `text` one letter at a time; resolves when done or when cancelled() turns true */
export async function typeInto(el, text, cancelled = () => false, speed = 55) {
  if (!el || el.disabled || el.readOnly) return false;
  try { el.focus({ preventScroll: true }); } catch { /* ignore */ }
  if (el.type === "date" || el.type === "time" || el.type === "datetime-local" || el.type === "number") {
    setValue(el, text);
    return true;
  }
  let v = "";
  for (const ch of String(text)) {
    if (cancelled()) return false;
    v += ch;
    setValue(el, v);
    await new Promise((r) => setTimeout(r, speed));
  }
  return true;
}

/* choose an option in a <select> whose text starts with `want` (or the first real option) */
export function chooseOption(el, want) {
  if (!el || el.tagName !== "SELECT" || el.disabled) return false;
  const opts = [...el.options].filter((o) => !o.disabled && o.value !== "");
  const o = (want && opts.find((x) => norm(x.text).startsWith(norm(want)))) || opts[0];
  if (!o) return false;
  setValue(el, o.value);
  return true;
}

export const isEmptyField = (el) => !!el && "value" in el && String(el.value || "") === "";

/* today / dates for examples: "today", "today+7", "now", "now+2h" */
export function exampleValue(ex) {
  if (typeof ex !== "string") return ex;
  const m = ex.match(/^(today|now)(?:\+(\d+)([dh])?)?$/);
  if (!m) return ex;
  const d = new Date();
  const n = Number(m[2] || 0);
  if (m[3] === "h") d.setHours(d.getHours() + n); else d.setDate(d.getDate() + n);
  const pad = (x) => String(x).padStart(2, "0");
  const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  return m[1] === "now" ? `${day}T${pad(d.getHours())}:00` : day;
}
