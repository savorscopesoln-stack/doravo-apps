# Doravo Core apps — source and release notes

Both apps open `https://www.doravocore.co.ke/login?source=app`. All Doravo features come from the live site, so a new app version is only needed when the app shell itself changes. From 1.2.0 the apps **update themselves** from GitHub Releases (see *In-app updates* below).

The site recognises the apps by ` DoravoApp/<version> (Android)` / ` (Windows)` at the end of the user agent (`isNativeApp` in `frontend/src/utils/pwaInstall.js`).

## Versions

| Version | Date | What changed |
|---|---|---|
| 1.7.0 (Android versionCode 8 and Windows) | December 2026 | Both regular apps bundle the generic offline school-server EXE and save a school-personalized copy using a small signed configuration. See `CHANGES-1.7.0.md`. |
| 1.6.0 (Android versionCode 7, Android only) | December 2026 (website update 77) | One fingerprint or face scan signs you in (the app's own key in the phone's secure hardware; website passkeys do not work in a WebView); app lock on opening and after 3 minutes away while signed in; no "You are offline" / "Back online" messages. See `CHANGES-1.6.0.md`. |
| 1.5.0 (Android versionCode 6) | December 2026 (website update 35) | Live Classes: microphone allowed on Doravo pages in both apps; Windows can share the screen (system picker). See `CHANGES-1.5.0.md`. |
| 1.4.1 (Windows only) | December 2026 | Fix for the "isDestroyed at BrowserWindow.fit" error on resize; main-process errors go to a log file. See `CHANGES-1.4.1.md`. |
| 1.4.0 (Android versionCode 5) | December 2026 (website update 31) | Phone / computer notifications with a counter on the app icon / taskbar (no Firebase: the apps ask `GET /api/app-devices/feed` with a device token), sign-in and sign-out empty the Back list, less lag (no offscreen pre-raster, bridge sent once per page, fewer cookie writes, top-bar shine only while loading), our photo faint behind the loading screen, and the loading screen waits until the page's data has arrived. See `CHANGES-1.4.0.md`. |
| 1.3.0 (Android versionCode 4) | December 2026 | Native polish: pull-to-refresh, bottom messages with actions, haptics, bars that follow the page colour and theme, sliding print window with predictive Back, link menu, full-screen video, offline/back-online notices, new offline page, animated update screen (Android); find in page, window kept on screen, zoom remembered, theme-aware title bar, taskbar download progress, mouse back/forward, Check for updates, shortcuts (Windows). See `CHANGES-1.3.0.md`. |
| 1.2.0 (Android versionCode 3) | December 2026 (update 30) | In-app updater: new versions download in the background and install when the app is closed (Android: after leaving it). Downloads moved from Drive to GitHub Releases. |
| 1.1.0 (Android versionCode 2) | December 2026 (update 28) | Loading screen instead of a blank window while the site loads; thin progress bar for later full page loads; the page theme (light or dark) is remembered for the next start. |
| 1.0.0 (versionCode 1) | December 2026 (update 25) | First release. |

### Doravo Exam Kiosk and the offline school server

- `kiosk/` is a separate Windows x64 exam browser (1.0.0), with configurable school URLs, LAN certificate pinning, quit password, reload/clock and network rules. It supports the same SEB-required assessments without replacing Safe Exam Browser. See `kiosk/README.md`.
- `offline-server/` contains the source for the generic Windows school-server template. GitHub builds it from source and stages identical copies into the regular Android and Windows apps and kiosk; no EXE is committed. The apps append a signed school configuration locally. The generic file refuses to start without that configuration. See `offline-server/README.md`.

### The loading screen (1.1.0)

Both apps show the same loading screen as the website (`frontend/index.html`, `#dv-boot`): the Doravo mark breathing inside two turning rings with an orbiting dot, changing status lines, a progress bar, and after 6 s a "Slow connection" line with a **While you wait** tips card that changes every 5.5 s. A **Try again** button appears after 35 s. The words and tips are the same in all three places; if you change them, change them in `index.html`, `LoaderView.java` and `windows/app/loading.html`.

The loading screen goes away when the page has really drawn something, not when the network says "finished". Both apps run the same check (`READY_JS` in `MainActivity.java` and `main.js`) every 350 ms (250 ms before 1.4.0): the website's own loading screen has gone, `#root` holds visible content and, from 1.4.0, `window.__doravoSettled()` says the page's data has arrived (at most 15 s more). The offline page counts as drawn. The check also reads the page's theme, which is saved so the next start opens in the same colours.

- **Android:** `LoaderView.java` draws everything on a Canvas, so it shows from the first frame, before the WebView is ready. The bar follows the WebView's real progress and creeps on its own when the page is quiet. `TopProgress.java` is the 3 dp bar for later full page loads. The window background is now `#F8FAFC` (`doravo_loading`), so there is no white or maroon flash. Also new: `LOAD_DEFAULT` cache mode, `setOffscreenPreRaster(true)` and an important renderer priority.
- **Windows:** the window now opens at once with `app/loading.html` in a `WebContentsView` over the site, which loads underneath. `main.js` reports progress (10 % started, 45 % answered, 75 % built) and removes the overlay when the page has drawn. `app/topbar.html` is a 3 px strip for later full page loads (`did-start-loading` / `did-stop-loading`). **Try again** on the overlay changes its URL hash, and `main.js` then reloads the site.
- **Testing on a slow line:** `proj/tools/slowserve/serve.py` serves the website's `dist/` and holds every JS file back for `DELAY` seconds (`DELAY=12 python3 serve.py 5190`). The Windows app can be pointed at it while developing: `DORAVO_START_URL=http://localhost:5190/login?source=app npx electron .`. This works only when the app is not packaged; the installed app always opens the real site.

### Native polish (1.3.0)

Full list and file map: `CHANGES-1.3.0.md`. In short:

- **Android:** new views `Ui.java` (palette, ripples, Material motion curves, haptics), `Spinner.java`, `Snack.java` (replaces every Toast), `PullRefresh.java`, `Sheet.java`. `MainActivity` paints the status and navigation bars from the page's `<meta name="theme-color">` and `data-theme` (reported by `doravo-bridge.js` through `DoravoNative.chrome`), so on Android 15+ the root `Shell` draws the strips behind the bars. Pull-to-refresh starts only when the page says so on each touch (`DoravoNative.pullable`, see the bridge): not in a scrolled element, not with a dialog open, not after typing on the page, never on exam pages (`Updater.busyUrl`). `navigator.vibrate` becomes `DoravoNative.haptic`.
- **Windows:** `app/window-state.js` (window place and zoom, tested), `app/find.html` + `app/find-preload.js` (Ctrl+F; IPC `doravo-find`, `doravo-find-close`), theme changes reported from the page through a console marker (`__doravo_theme:`), `checkForUpdatesNow()` in `updater.js` for Help > Check for updates.
- **Both:** the offline pages are written by `tools/make_offline.py` (one design, two apps); they count down and try again by themselves, and Windows retries the address that failed (`offline.html?url=`).
- **Release notes:** `release/publish.mjs` now ends every release's notes with `App versions: Android x, Windows y.`; the website's landing page reads the versions from the newest release (`frontend/src/utils/appUpdate.js`, `appsFromRelease`).

## In-app updates (1.2.0, update 30)

Updates are **not optional**. While an app is open and online it checks for a new version (Android: 8 s after start, on every return to the app and at most every 3 hours; Windows: shortly after start, every 3 hours, when the internet comes back and after the computer wakes), downloads it in the background, checks it, and installs it when the user is done.

**Where updates come from.** Every release is a GitHub release of `savorscopesoln-stack/doravo-apps` (public). The apps first ask `https://www.doravocore.co.ke/app-updates/<android|windows>/…`, which `frontend/vercel.json` redirects to `github.com/savorscopesoln-stack/doravo-apps/releases/latest/download/…`; if that fails they ask GitHub directly. So the repository can be renamed later by changing only the redirect (old apps keep using the site address). The website's download buttons use the same `releases/latest/download/` links, so they always give the newest version.

| App | Feed | What it does |
|---|---|---|
| Android | `latest-android.json` `{version, versionCode, file, url, sha256, size, released}` | Downloads the APK (resumable) to app storage, then checks SHA-256, size, package name, versionCode and that the URL is the Doravo site or this repo's releases. About 90 s after the user leaves the app a JobScheduler job installs it with `PackageInstaller` and `USER_ACTION_NOT_REQUIRED`: **silent on Android 12+** (the app is the installer of record and targets SDK 36). Never during an exam, e-assessment or quiz page. If it has not installed by the next start, a full-screen **Update Doravo** screen installs it before the app can be used (Android 7–11 always confirm once per update; the user must also allow *Install unknown apps* for Doravo once). After 3 failures of the same version it stops forcing it until a newer one appears. |
| Windows installer | `latest.yml` (electron-updater, generic provider, falls back to GitHub) | electron-updater downloads (differential, using the `.blockmap`) and installs silently when the app quits; a notification says when it is ready. Log: `%APPDATA%/Doravo Core/updates.log`. |
| Windows portable | `latest-portable.json` `{version, file, url, sha256, size, released}` | Downloads the new exe next to the running one, checks SHA-256, and on quit a small script waits for the app to exit and swaps the file in place. |

Code: `android/src/ke/co/doravocore/app/Updater.java`, `UpdateJob.java`, `UpdateReceiver.java` (+ `MainActivity.java`); `windows/app/updater.js`, `windows/app/update-core.js`.

**Not self-updating:** apps 1.0.0 and 1.1.0 (no updater): the website shows them a line, *Install the new Doravo app once* (`frontend/src/components/AppUpdateBanner.jsx`, below `APP_SELF_UPDATING` in `landingContent.js`). Copies installed from Google Play are updated by Play (the Play AAB is built without the install permissions, `build/AndroidManifest.play.xml`).

### Publishing a new version

**Automatic (normal way).** Raise the version and push to `main`:

- `apps/android/app.properties`: `versionCode` +1 **and** `versionName` (for example 3 → 4 and 1.2.0 → 1.2.1);
- `apps/windows/package.json`: `version` (for example 1.2.0 → 1.2.1);
- `apps/kiosk/package.json`: `version` when the exam kiosk changes (for example 1.0.0 → 1.0.1).

The push starts `.github/workflows/apps-release.yml`. Its first job (`apps/release/what-to-build.mjs`) compares those versions with the latest GitHub release and builds **only the app whose version went up**; unchanged apps are copied from the previous release. A separate job builds the generic offline template from Go/Node source and passes the verified artifact to the native builds. Then `publish.mjs` publishes the release `v<highest version>` (or a new patch tag for a kiosk-only change). Within 3 hours every open regular app has it, and it installs the next time the user leaves or closes the app. The kiosk deliberately does not auto-update during exams.

- Pushes that change only `frontend/` or `backend/` never start a release, and need none: the apps show the live site. Deploy the website as usual.
- A push that edits those two files without raising a version runs the check and stops with "Nothing to release".
- The workflow can also be started by hand: **Actions › Release the apps › Run workflow**. It publishes only when a version is new; to release again, raise the relevant version first.
- First run **Actions › Build offline school-server template** if the website needs the static template before the first app release. It publishes the generic template to the dedicated prerelease `school-server-template-v1`; this does not replace the latest app release.
- One-time setup is at the top of the workflow file: three secrets (`ANDROID_KEYSTORE_BASE64`, `ANDROID_STORE_PASSWORD`, `ANDROID_KEY_PASSWORD`) and *Read and write* workflow permissions. Never commit `android/keys/`: the repository is public (the root `.gitignore` excludes it). No prebuilt APK, AAB, installer or template belongs in Git.

**From your own computer (fallback).** Build (`bash android/build.sh`; in `windows/`, `npm run dist`), check with `node release/publish.mjs --dry-run` (writes everything to `release/out/` without uploading), then `GITHUB_TOKEN=<token> node release/publish.mjs --notes "What changed"`. The token is a fine-grained GitHub token for `doravo-apps` with **Contents: read and write**. The script makes a draft release, uploads every file and publishes it as *latest*; it refuses to reuse a tag or to publish an Android build whose versionCode was not raised. `--replace` re-creates a release with the same tag (only for a broken upload).

**Tests:** `node release/test/publish.test.mjs` (fake GitHub, 8), `node release/test/what-to-build.test.mjs` (5), `cd windows && npm test` (5 + 6 window-state + 9 notify-core), `cd android && java test/UpdaterRulesTest.java` (6, plus 1 that needs a dry run), `cd android && java test/NotifierRulesTest.java` (5), `python3 android/test/bridge_test.py` (16, including the 1.3.0 pull/colour/haptic reports).

## Android (`android/`)

- Package `ke.co.doravocore.app`, minSdk 24 (Android 7.0), targetSdk 36. Written in plain Java with a WebView; no Gradle.
- `assets/doravo-bridge.js` passes blob and data downloads, FileSaver, jsPDF and `window.print` to `DoravoNative` (MainActivity). Files go to `Downloads/Doravo` (MediaStore on Android 10+; `SavedFilesProvider` on 7–9).
- **Build:** `bash build.sh` (about 6 s). It needs the toolchain in `$ANDROID_TOOLS` (default `/home/user/.cache/android`): build-tools 36 in `bt/`, `android-36/android.jar`, JDK 17 in `jdk/` and `bundletool.jar`. Output: `out/Doravo-Core-<ver>.apk` and `.aab`.
- **New version:** raise `versionCode` (by 1) and `versionName` in `app.properties`, then push to `main`. GitHub builds and publishes the signed APK and AAB; the website download redirects to GitHub Releases. Do not upload a prebuilt APK or AAB to Git or Drive.
- `test/bridge_test.py` (Playwright) checks the download bridge.

### Release key: keep it safe

`keys/doravo-release.jks` (alias `doravo`, valid to 2056; passwords in `keys/keystore.properties`) signs every version. **If it is lost, phones can't update the app; people would have to uninstall it and install a new app.** Keep two copies offline, for example a USB disk and a password manager. Don't put it in a public repository. The `keys/` folder is not in the update zip.

Signing certificate SHA-256: `F0:B9:29:5D:84:B5:01:46:D8:E7:15:87:BE:08:02:A5:8C:73:50:39:DD:F0:0B:D7:CC:7E:FE:BE:61:BA:2E:CD`

### Action needed before January 2027: Android developer verification

Google is rolling out Android developer verification worldwide from **January 2027**. After that, certified Android phones (Android 8+) will only install apps whose package name is registered to a verified developer. Unregistered apps need Google's slow "advanced flow" (developer options and a 24-hour wait).

To keep the APK installing normally:

1. Create an account in the **Android Developer Console** (or use a Google Play Console account) as Doravo, and verify the organisation's identity (documents, and the website verified in Google Search Console).
2. Register the package name **`ke.co.doravocore.app`** with the signing certificate above. Google gives a proof step: an APK signed with the release key, sometimes with a small file it asks you to include. Rebuild with `build.sh` after adding that file to `assets/`.
3. If you publish on Google Play, upload `Doravo-Core-<ver>.aab`; Play then registers the app automatically.

Sources: developer.android.com/developer-verification and the Android Developers Blog (June 2026).

## Windows (`windows/`)

- Electron 45 with electron-builder 26 (NSIS installer + portable). `app/main.js` handles:
  - single instance and the remembered window size
  - downloads to `Downloads\Doravo`, with unique names, a notification, and PDFs that open on their own
  - camera, location and notification permissions for Doravo pages only
  - popups and external links
  - the offline page (`app/offline.html`), menus and the right-click menu
- `buildres/afterPack.js` writes the icon and version details into the exe with `resedit`, so no Wine is needed for that step.
- **Build** (Linux):
  1. `npm install`
  2. Install Wine with 32-bit support (`wine`, `wine32:i386`). It is only needed to make the NSIS uninstaller.
  3. Run `npm run dist`.

  Output: `out/Doravo-Core-Setup-<ver>.exe` and `out/Doravo-Core-<ver>-portable.exe`. On a machine with less than 2 GB of RAM, 7-Zip runs out of memory at `-mx=9`; wrap the `7za` binary in `~/.cache/electron-builder/7zip*/…/bin/` so it adds `-mmt=1 -md=32m`.
- **New version:** see *Publishing a new version* above. Drive is no longer used for app downloads.
- **Code signing (recommended):** an OV or EV code-signing certificate, or Azure Trusted Signing, removes the "Windows protected your PC" warning. Configure electron-builder signing and set `win.signExecutable` to `true` when a trusted certificate is available. The current GitHub workflow builds unsigned Windows apps unless signing is configured.

## Where the files are

Every release on https://github.com/savorscopesoln-stack/doravo-apps/releases holds:

| File | Used by |
|---|---|
| `Doravo-Core-<v>.apk`, `latest-android.json` | Android updater |
| `Doravo-Core-<v>.aab` | Google Play upload, when built by CI |
| `Doravo-Core.apk` | website **Download for Android** |
| `Doravo-Core-Setup-<v>.exe`, `.blockmap` (also the previous one), `latest.yml` | Windows installer updater |
| `Doravo-Core-Setup.exe` | website **Download the installer** |
| `Doravo-Core-<v>-portable.exe`, `latest-portable.json` | portable updater |
| `Doravo-Core-Portable.exe` | website **Download portable** |
| `Doravo-Exam-Kiosk-<v>.exe`, `Doravo-Exam-Kiosk.exe`, `latest-kiosk.json` | exam kiosk |
| `Doravo-School-Server-template-v1.exe`, `latest-school-server.json` | generic offline template (not for direct school use) |
| `SHA256SUMS.txt` | checksums |

The 1.1.0 files on Drive (`1WK066pTJO2GXSgJrGbrAEzT1FgeDduR2`, `1HTBULk3buIFZj-lUwfUqEWpcuXXAyfdy`, `1m0CL27nYwNyDTY9VjvSitWCWtcqle8ld`) are no longer linked from the website.
