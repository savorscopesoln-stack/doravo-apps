# Instructions for AI assistants and contributors

Before changing any code in this folder, read **`UI_RULES.md`** and follow it in every change:

1. **No accent borders** — never add thick coloured one-sided border stripes (borderLeft/borderTop/borderRight ≥ 2px) to cards, headers, boxes, notices or quotes.
2. **Full screen only** — never build popups/modals/dialogs. Anything that sits over a page is an opaque, full-screen page with a Close button (use the shared `Modal`). Page content fills the full width.
3. **Keep the global Back + Home bar** (`src/components/NavBar.jsx`) on every signed-in page.
4. **Every admin-side table or log must export as PDF and CSV with the school letterhead** — tables get it automatically (`AutoTableExport`); logs/lists use `<ExportButtons />`; never hand-build a CSV (use `src/utils/tableExport.js`).

Run `npm run check:ui` after UI changes; it also runs before every `npm run build`.
