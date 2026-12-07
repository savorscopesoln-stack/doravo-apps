# Doravo Core: hotfix 32a (Vercel build error)

## The error
Vercel stopped with:

    [UNRESOLVED_IMPORT] Could not resolve './components/AppUpdateBanner' in src/App.jsx

`App.jsx` uses `frontend/src/components/AppUpdateBanner.jsx`, which arrived in update 30 together with
`frontend/src/utils/appUpdate.js`. Your GitHub copy has the newer `App.jsx` from update 31/32, but not those two
files. Update zips only carry the files that changed, so a skipped update (or files that were copied but never
`git add`-ed) leaves holes like this one.

## The fix
1. This zip has the **complete website folder** (`frontend/`, everything except `node_modules`/`dist`), built and
   checked here, so every missing file comes back at once, not one per failed deploy.
2. New `frontend/scripts/check-imports.mjs`. It now runs before every build (`prebuild`), and you can run it yourself
   with `npm run check:imports`. It lists **every** missing file in one go, flags wrong letter case
   (`appUpdateBanner` vs `AppUpdateBanner`: fine on Windows, fails on Vercel), and in a git folder lists files that exist
   on your PC but were never committed.

No backend change. No database change. No app change.

## Checked here
- Import check: 381 files, all imports found.
- `npm run build` exits 0 (vite, prerender 12/12 pages, sw-precache), including from a fresh copy of this folder.
- The check fails correctly when it should: with a deleted file, a wrong-case file, and a file that was not committed.
