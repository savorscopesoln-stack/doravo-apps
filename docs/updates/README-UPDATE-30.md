# Doravo Core — Update 30: the apps update themselves

Includes everything in updates 16–29. The zip has three folders: `frontend/`, `apps/` and `.github/` (plus a root `.gitignore`). Nothing in the backend changed.

**Database:** nothing to run. **New website packages:** none. **Apps:** new version **1.2.0** (Android versionCode 3).

Until now a new app version meant every user had to download and install it again. From 1.2.0 the Android and Windows apps update themselves:

- While the app is open and online it checks for a new version and **downloads it in the background**.
- It **installs when the user is done**: on Windows when Doravo is closed, on Android about 90 seconds after the user leaves the app.
- Updates are **not optional**. If an Android update has not installed by the next time Doravo opens, an **Update Doravo** screen installs it before the app can be used.
- An update **never installs while an exam, e-assessment or quiz is open**.
- Updates come from **GitHub Releases** of `savorscopesoln-stack/doravo-apps`. Each download is checked before it is installed: SHA-256, size and address, and on Android also the package name and versionCode. Android itself also refuses any APK that is not signed with the Doravo key.

Website changes for Doravo's own features still reach the apps at once, as before, because the apps show the live site. A new app version is only needed when the app itself changes.

---

## 1. What to do, in this order

**Order matters.** The website's download buttons now point at GitHub, so the first release must exist before you deploy the frontend.

1. **Put the project in the repository** `savorscopesoln-stack/doravo-apps` (it is still empty): `frontend/`, `backend/`, `apps/`, `.github/` and `.gitignore` at the top. The root `.gitignore` keeps out `.env` files, `node_modules`, build output and **`apps/android/keys/`**. The repository is public, so check that **no `.env` file and no `keys/` folder** is in it before you push.
2. **Publish release v1.2.0.** Choose one of these:
   - **From your computer:** build the apps (see `apps/README-APPS.md`), then run
     `GITHUB_TOKEN=<token> node apps/release/publish.mjs --notes "Apps update themselves"`.
     Make a fine-grained token at GitHub › Settings › Developer settings, with access to `doravo-apps` only and **Contents: Read and write**. If you have not pushed anything yet, add `--init`.
   - **From GitHub:** set up the three secrets described at the top of `.github/workflows/apps-release.yml`, then go to **Actions › Release the apps › Run workflow**. GitHub builds the APK and both Windows files and publishes them.
3. Open https://github.com/savorscopesoln-stack/doravo-apps/releases/latest and check that it shows **v1.2.0** with 11 files.
4. **Deploy the frontend** (Vercel). The downloads and the update addresses (`/app-updates/…`) now redirect to the latest GitHub release.
5. Tell users with the **old apps (1.0.0 or 1.1.0)** to install 1.2.0 **once**; the website shows them a line saying so. After that they never need to download Doravo again.

## 2. Publishing later versions

1. Raise the version: `apps/android/app.properties` (`versionCode` +1 and `versionName`) and/or `apps/windows/package.json` (`version`).
2. Run the GitHub action, or build and run `publish.mjs` as in step 2 above.

Within 3 hours every open app has downloaded it. It installs the next time the user leaves or closes the app. An app whose version did not change is carried over to the new release unchanged. Details: `apps/README-APPS.md` › *In-app updates*.

## 3. What users see

| App | Update |
|---|---|
| Android 12 and newer | Silent. The first time an update is ready, an **Update Doravo** screen asks the user to **Allow updates** (turn on *Allow from this source*) once. After that, updates install by themselves after the user leaves the app; they stay signed in. |
| Android 7 to 11 | Android always asks: the **Update Doravo** screen opens the install box, and the user taps **Install** or **Update**. This happens once per new version. |
| Windows installer | Silent when Doravo closes (differential download). A small notice says when an update is ready. Installs made "for anyone who uses this computer" ask an administrator to confirm. |
| Windows portable | The new exe downloads next to the old one and replaces it when Doravo closes, even on a flash disk. |
| Apps 1.0.0 and 1.1.0 | A line at the top asks the user to install the new app once, with the download button. It is hidden during exams. |
| Copies from Google Play | Updated by Play, not by Doravo. The Play AAB is built without the install permission. |

## 4. Files

**Apps**
- `apps/android/src/ke/co/doravocore/app/Updater.java` (new): checks, downloads (resumable), verifies and installs with `PackageInstaller`.
- `UpdateJob.java` (new): installs after the user leaves the app.
- `UpdateReceiver.java` (new): handles the install result.
- `MainActivity.java`: when updates are checked; the **Update Doravo** screen.
- `AndroidManifest.xml`: `REQUEST_INSTALL_PACKAGES` and `UPDATE_PACKAGES_WITHOUT_USER_ACTION`, the job and the receiver.
- `build.sh`: the Play AAB is built without those permissions.
- `app.properties`: 1.2.0 / versionCode 3.
- `test/UpdaterRulesTest.java` (new): checks the download-address and exam-page rules with Java's own regex engine.
- `apps/windows/app/updater.js` and `update-core.js` (new): electron-updater for the installer; download, check and swap for the portable version.
- `main.js` and `package.json`: 1.2.0, `electron-updater`, the publish feed.
- `test/update-core.test.js` (new).
- `apps/release/publish.mjs` (new): builds the manifests and checksums, then makes the GitHub release.
- `apps/release/test/publish.test.mjs` (new): tests it against a fake GitHub.
- `.github/workflows/apps-release.yml` (new): builds and publishes on GitHub.
- `.gitignore` (new, repository root).
- `apps/README-APPS.md`: new sections *In-app updates*, *Publishing a new version* and *Where the files are*.

**Website (`frontend/`)**
- `vercel.json`: redirects `/app-updates/android|windows/<file>` and the old `/downloads/Doravo-Core*.apk|exe` addresses to the latest GitHub release.
- `public/downloads/Doravo-Core.apk` is deleted. When you copy the zip over your project, **delete this file yourself**; otherwise it would be served instead of the redirect.
- `src/config/landingContent.js`: download buttons point to GitHub; `APP_VERSION` and `APP_SELF_UPDATING` are 1.2.0; new FAQ *Do the Doravo Core apps update themselves?*; the Windows FAQ no longer mentions Google Drive.
- `src/utils/appUpdate.js` and `src/components/AppUpdateBanner.jsx` (new): the line for old apps. `App.jsx` shows it.
- `index.html`, `public/llms.txt`, `llms-full.txt` and `sitemap.xml` are regenerated with the new links.
- `scripts/test-offline-pack.mjs`: new update 30 test.

**Manual:** chapter 26 has a new section, *Updates to the Android and Windows apps*. The install steps no longer mention Google Drive, there are two new troubleshooting entries, and *What's new* has an entry for this update.

## 5. Tests

| Test | Result |
|---|---|
| Release script against a fake GitHub | 8/8 |
| Windows update-core | 5/5 |
| Android updater rules | 8/8 |
| Android bridge | 9/9 |
| Frontend: cache, offline, offline-school | 25, 16, 19 |
| Frontend: guides, timetable-pdf | 18, 16 |
| Frontend: results-analytics, nav-progress | 7, 7 |
| Frontend build and lint of the changed files | OK |
| `publish.mjs --dry-run` on the real 1.2.0 builds | 11 files, manifests checked |
