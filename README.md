# Doravo Core

School management system: website, server and the Android and Windows apps.

| Folder | What it is |
|---|---|
| `frontend/` | The website (React + Vite), deployed on Vercel. See `frontend/README.md`. |
| `backend/` | The API server (Node.js + SQL Server). Copy `backend/.env.example` to `.env` on the server; never commit `.env`. |
| `apps/` | The Android app (`apps/android`, built without Gradle by `build.sh`) and the Windows app (`apps/windows`, Electron). They show the live site and update themselves from this repository's Releases. See `apps/README-APPS.md`. |
| `.github/workflows/apps-release.yml` | Builds the apps and publishes a release: **Actions › Release the apps › Run workflow**. |
| `docs/updates/` | Notes for each update. |

## Releasing a new app version

Raise the version and push to `main`; GitHub builds and publishes the release by itself:

- Android: `apps/android/app.properties`, `versionCode` +1 and `versionName`;
- Windows: `apps/windows/package.json`, `version`.

Only the app whose version went up is rebuilt. Every installed app (1.2.0 or newer) downloads the new version in the background and installs it when it is closed. Website changes (`frontend/`, `backend/`) need no app release: deploy the site and the apps show the change at once.

## Never commit

`.env` files, `apps/android/keys/` (the Android signing key) and `keystore.properties`. The `.gitignore` already excludes them.
