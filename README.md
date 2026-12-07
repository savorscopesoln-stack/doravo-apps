# Doravo Core

School management system: website, server and the Android and Windows apps.

| Folder | What it is |
|---|---|
| `frontend/` | The website (React + Vite), deployed on Vercel. See `frontend/README.md`. |
| `backend/` | The API server (Node.js + SQL Server). Copy `backend/.env.example` to `.env` on the server; never commit `.env`. |
| `apps/` | The Android app (`apps/android`, built without Gradle by `build.sh`) and the Windows app (`apps/windows`, Electron). They show the live site and update themselves from this repository's Releases. See `apps/README-APPS.md`. |
| `.github/workflows/apps-release.yml` | Builds the apps and publishes a release **by itself** when a push raises an app version (it can also be run by hand: **Actions › Release the apps › Run workflow**). |
| `docs/updates/` | Notes for each update. |

## Releasing a new app version

1. Raise the version in `apps/android/app.properties` (`versionCode` +1 and `versionName`) and/or `apps/windows/package.json`.
2. Commit and push to `main`. GitHub builds only the app whose version went up and publishes the release; the commit message becomes the release notes.

Pushes that do not raise a version (website or server changes) do not make a release, and do not need one: the apps show the live website.
Every installed app (1.2.0 or newer) downloads the new version in the background and installs it when it is closed.

## Never commit

`.env` files, `apps/android/keys/` (the Android signing key) and `keystore.properties`. The `.gitignore` already excludes them.
