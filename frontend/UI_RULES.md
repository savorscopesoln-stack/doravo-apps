# UI RULES — read before changing any screen

These rules apply to **every** page, tab and component in this frontend, and to every
future version. They are enforced automatically: `npm run check:ui` runs before every
`npm run build` and fails the build if a rule is broken.

---

## 1. NO ACCENT BORDERS

**Never** add a thick, coloured, one-sided border (a "stripe") to a card, panel, header,
box, quote, notice, stat tile or section title.

Not allowed (examples):

```js
borderLeft: "4px solid var(--primary)"      // stripe down the side of a header / card / quote
borderTop:  `5px solid ${statusColor}`       // coloured bar across the top of a card
borderLeftWidth: 8                           // "thicker left edge" notices
```
```css
.note { border-left: 3px solid var(--warning); }
.role-card { border-top: 3px solid var(--maroon); }
```

Use instead: a normal **1px full outline** (`border: "1px solid var(--border)"`), a tinted
background (`var(--primary-tint)`, `var(--warning-tint)` …), an icon, or a status chip to
show meaning. Colour is carried by the text/chip/background, never by a stripe.

Still fine (these are not accent stripes): loading spinners (one coloured arc on a round
animated element), the active-tab underline, 1px dividers and table rules, avatar rings and
full outlines on selected options.

Applies to inline styles, CSS-in-JS strings, `<style>` blocks, `.css` files and Tailwind
(`border-l-4`, `border-t-4` …). Printed/PDF documents (report cards, transcripts, letters)
follow the same rule.

## 2. EVERYTHING OPENS FULL SCREEN — NO POPUPS

**Never** build a popup / modal / dialog / lightbox / slide-over: no dimmed backdrop with a
card floating in the middle, no `window.open` windows used as dialogs.

- A screen, tab, form, preview or "details" view that sits on top of the current page must be an
  **opaque, full-screen page** (`position: fixed; inset: 0; background: var(--bg)`), scrollable,
  with a header that has a clear **Close** button (and **Esc** closes it).
- Use the shared `Modal` in `src/pages/AdminEAssessments.jsx` / `src/components/mainExams/shared.jsx`
  (they are full-screen pages). **Do not** reintroduce a card-in-the-middle version, and do not
  give a `Modal` a `maxWidth`.
- Page content fills the available width. Do not cap a screen with `maxWidth: 720/1000/1200`
  and centre it (LMS screens use `S.page` in `pages/lms/lmsUtil.js`, which is full width).
- Never use `rgba(...)` / `var(--backdrop)` translucent backdrops with `position: fixed; inset: 0`.

Reviewed exceptions (not tabs or pages — keep this list short, see `ALLOW` in
`scripts/check-ui-rules.mjs`): mobile sidebar-drawer scrims, the biometric sign-in sheet, the
trial-ended notice, the exam lock screen, the landing page's decorative illustration, toasts.
A new exception needs a reason added to `ALLOW`.

## 3. GLOBAL BACK + HOME BAR STAYS ON EVERY SIGNED-IN PAGE

`src/components/NavBar.jsx` (mounted once in `App.jsx`) pins **Back** and **Home** buttons to
the top of every signed-in page. Do not remove it, do not hide it on new routes (the only
hidden routes are listed in `HIDDEN_EXACT` / `HIDDEN_PREFIX`: public/sign-in pages, shared
report/transcript links and the exam-taking page), and do not stack another full-width bar at
`top: 0` above it.

- Full-screen overlays automatically start below the bar (`--navbar-h`). New fixed-position
  toasts/banners at the top of the screen must use
  `top: "calc(var(--navbar-h, 0px) + 16px)"` so the bar never covers them.
- Every new route should work with the bar: no extra "Back" button is needed on the page itself.

## 4. EVERY TABLE AND LOG CAN BE EXPORTED (PDF + CSV, WITH THE SCHOOL LETTERHEAD)

Any table, list or log that shows fetched data on an **admin-side** screen must offer **PDF** and
**CSV** downloads, and both files must carry the school letterhead (name, motto, address, phone /
email / website from School Settings; the PDF also has the logo) plus the report title and the
date generated.

How it is done — do not write your own exporter:

- **Tables (`<table>`)** get a "PDF | CSV" toolbar **automatically** from
  `src/components/AutoTableExport.jsx` (mounted once in `App.jsx`). Nothing to add. It exports what
  the table shows, minus action buttons and checkbox columns. Name your table with a heading
  right above it (or `aria-label` / `<caption>`) so the file gets a good title.
- **Logs and lists that are not tables, and anything paged on the server**, use
  `<ExportButtons />` (`src/components/ExportButtons.jsx`). Pass `getData` to fetch **all** rows,
  not just the page on screen (see the Activity Log in `AdminEAssessments.jsx`).
- Any custom export code must call `downloadCsv` / `downloadPdf` from `src/utils/tableExport.js`
  (CSV gets the letterhead rows and spreadsheet-formula protection; PDF goes through `pdfExport.js`).
  Never build a CSV by hand with `new Blob([...], { type: "text/csv" })`.
- A table that already has its own PDF **and** CSV buttons just above it is skipped automatically.
  A printable document (report card, transcript, result slip) or a table you export yourself
  should carry `data-no-export` so it does not get a second toolbar.
- Student, teacher and public screens do not get the automatic toolbar.

---

## For developers and AI assistants

1. Read this file before editing or adding any screen.
2. When asked for a "popup", "modal", "dialog" or "side panel", build a full-screen page instead
   (§2) and tell the requester you did.
3. When asked to "highlight" or "accent" a card, use a tint, chip or icon — not a coloured
   border stripe (§1).
4. Admin-side tables/logs must be exportable as PDF + CSV with the school letterhead (§4) — use the shared helpers.
5. Run `npm run check:ui` (also runs on `npm run build`). Fix what it reports; do not weaken the
   script or add to `ALLOW` just to make a build pass.
