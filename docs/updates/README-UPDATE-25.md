# Doravo Core — Update 25

Includes everything in updates 16–24. Copy the `backend/` and `frontend/` folders over your project, keeping the folder structure. Then redeploy the **frontend** (Vercel). The backend did not change in this update, so redeploying it is optional.

**Database:** nothing to run.

This update adds the **Doravo Core apps for Android and Windows**, a **Download the apps** section on the landing page, and the install steps in the User Manual.

## The apps

| App | File | For | Where it is downloaded from |
|---|---|---|---|
| Doravo Core for Android | `Doravo-Core.apk` (0.2 MB, version 1.0.0) | Android 7.0 or newer | `https://www.doravocore.co.ke/downloads/Doravo-Core.apk` (in this update, `frontend/public/downloads/`), with the Google Drive copy as a second link |
| Doravo Core for Windows, installer | `Doravo-Core-Setup-1.0.0.exe` (100 MB) | 64-bit Windows 10 and 11 | Google Drive, folder *6. Apps (public download links)* |
| Doravo Core portable | `Doravo-Core-1.0.0-portable.exe` (99 MB) | 64-bit Windows 10 and 11, no installing | Google Drive, same folder |
| Google Play bundle | `Doravo-Core-1.0.0.aab` | Uploading to Google Play | `apps/release/` in this zip; not linked on the website |

The apps open `https://www.doravocore.co.ke/login?source=app` in their own window. Everything inside is the live site, so new Doravo features never need a new app. The apps add what a browser can't:

- Files downloaded in the app (report cards, receipts, Excel lists) are saved to **Downloads › Doravo**, with a message that opens them. PDFs open at once on Windows. Two files with the same name are kept as *name (1)*, *name (2)*.
- Printing uses the phone's or computer's own print box.
- The camera and location work for QR check-in, for Doravo pages only.
- Links to other sites open in the browser.
- A **No connection** page with **Try again** appears when the app starts without internet.
- Windows remembers the window size, runs as one window, and has File, Edit, View and Help menus.
- The site recognises the apps by `DoravoApp/1.0.0 (Android)` or `(Windows)` in the browser identification. Inside an app it treats Doravo as installed: there is no *Install now* line, and students and teachers stay signed in for 30 days as in the home-screen app.

The Windows exe files are on Google Drive because each is about 100 MB, more than GitHub allows for one file. Every link is in **one place**: `APP_DOWNLOADS` in `frontend/src/config/landingContent.js`. To host the files elsewhere (for example GitHub Releases), change only the `href` values there.

## Landing page

- New section **Download the apps** (`/#download`, after *On every phone*). It has three cards: Android, Windows installer and Windows portable. Each card shows the version, size and system needed, a download button, and numbered install steps. The steps cover *Allow from this source* and Play Protect on Android, and *Download anyway* on Google Drive, *Keep* in the browser and *More info › Run anyway* on Windows. A note covers iPhone, iPad and Mac (Install now, nothing to download) and explains why Windows asks for confirmation.
- **Apps** link in the top menu and **Download the apps** in the mobile menu.
- The phone-app install steps now point Android and Windows users to the downloads.
- **FAQ:** two new questions (*How do I install the Doravo Core app on Android?* and *How do I install Doravo Core on a Windows computer?*). *Can students and teachers install Doravo Core as an app?*, *Does Doravo Core work on phones?* and the *Delivery* fact were updated.
- **Search data:** `downloadUrl`, `softwareVersion` and the operating systems in the SoftwareApplication data, two new HowTo blocks, an **Apps** section in `llms.txt`, and `index.html` synced.
- `vercel.json` serves `/downloads/*.apk` as an Android package (as a download, no caching). The phone service worker never answers `/downloads/` from its cache, so a slow connection can't return the app page instead of the file.

**Files changed:**
- `frontend/src/config/landingContent.js`, `frontend/src/pages/Landing.jsx`, `frontend/src/config/landingStyles.js`
- `frontend/src/components/LandingChrome.jsx` (menu links), `frontend/src/components/LandingFx.jsx` (download icon)
- `frontend/src/utils/pwaInstall.js` (`isNativeApp`), `frontend/src/utils/appSession.js` (the apps count as installed)
- `frontend/public/lms-sw.js`, `frontend/scripts/write-sw-precache.mjs`, `frontend/scripts/test-offline-pack.mjs`
- `frontend/scripts/prerender-landing.mjs` (Apps section in llms.txt), `frontend/public/llms.txt`, `llms-full.txt`, `sitemap.xml`, `frontend/index.html`
- `frontend/vercel.json`
- `frontend/public/downloads/Doravo-Core.apk` (new)

## App source (`apps/`, new)

The source of both apps is in `apps/`, so they can be rebuilt; see `apps/README-APPS.md`. The Android **release signing key is not in this zip**. It is kept separately, and every future Android version must be signed with that same key, or phones will refuse to update the app.

## User Manual (separate download)

**Doravo-Core-User-Manual-v3 (Dec 2026, update 25).pdf** is in the *2. User manual* folder on Drive and replaces the update 24 edition. It has 240 pages and 203 figures. Changes:

- **Chapter 25, now "The Doravo apps on phones and computers":** a new part, *Download the Doravo Core apps (Android and Windows)*. It has the download section, a table of the apps, step-by-step installation for Android, the Windows installer and the portable version, and screenshots of the real installer and app window. A table explains what happens in the app (downloads folder, printing, camera, links, no connection, Windows menus), and the chapter says how to uninstall.
- **Troubleshooting:** Android won't install; *Windows protected your PC* or a blocked download; the Google Drive virus-scan page; where downloaded files are.
- *New in this edition* lists the apps.
- **Correction:** the teacher's examination report link has the class ranking, subject analysis and overall performance report (it does not have the candidate ranking).

## Checks

- Android: built and signed (APK v2 + v3, AAB validated by bundletool), the download bridge test passes 9/9.
- Windows: the installer was run on a test Windows environment (Wine). It installed the files, the uninstaller, the Start-menu and desktop shortcuts and the *Apps & features* entry. The exe carries the Doravo icon and version details. The app was run against the live site: sign-in page, app identification, three quick downloads saved as three files, the No connection page, and Try again.
- Downloads: every Drive file matches the built file (MD5). Public download tested anonymously.
- Frontend: lint gives 0 new errors on the changed files, UI rules pass, `test:offline` 14/14, `test:cache` 25/25, `test:guides` 14/14, and the production build and prerender are OK.
- Backend: unchanged since update 23 (1799/1799).
