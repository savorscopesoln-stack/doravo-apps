# Doravo Core — Update 28: loading screens and faster pages

Includes everything in updates 16–27. Copy the `frontend/` folder over your project, keeping the folder structure, then **redeploy the frontend**. Nothing in the backend changed in this update; redeploying it is not needed.

**Database:** nothing to run. **New packages:** none.
**Apps:** new **version 1.1.0** of the Android and Windows apps. The new APK is already in `frontend/public/downloads/Doravo-Core.apk`, and the website's download buttons point to the new Windows and Android files on Google Drive.

This update deals with the blank screen people saw while Doravo was loading, mainly on slow internet:
1. Both apps now show a loading screen, with a progress bar and tips, from the moment they open.
2. The website shows the same loading screen.
3. The website sends less code before the first page, and page changes show a progress bar at the top.

---

## 1. What people see now

| Where | Before | Now |
|---|---|---|
| **Android app**, while it opens | A plain maroon or white screen until the page arrived; on a slow line this could last 20 seconds or more | The **Doravo loading screen** shows from the first frame (see below), then fades into the page as soon as the page has drawn |
| **Windows app**, while it opens | No window at all until the page was ready, then a white window | The window opens **at once** with the same loading screen; the site loads underneath and replaces it |
| **Website**, opening a sign-in or dashboard link (for example `/login?source=app`) | A blank white page until all the app code had arrived. On these links the landing page's own copy (prerendered) was emptied and left blank | The loading screen shows within half a second, even on a very slow line, until the page is ready |
| **Moving between pages** | Nothing moved while the next page's code or data was coming, so people clicked again | A thin maroon **progress bar** runs along the top until the new page has its data, then fades |
| Saved app on a weak line (service worker) | Waited up to 4 s for a fresh copy of the app before opening the saved one | Waits **1.5 s** on 2G, 3G, Data Saver or a line slower than 600 ms; the fresh copy is still saved in the background for next time |

### The loading screen

Identical in the website, the Android app and the Windows app, in light and dark (the apps remember which theme the page used last time):

- The Doravo mark **breathes** inside two rings turning in opposite directions, with a small dot orbiting.
- **Status lines** change every 2.4 s: *Connecting to your school…*, *Getting your dashboard ready…*, *Loading your timetable and results…*, *Bringing in the latest updates…*, *Almost there…*
- A **progress bar** with a moving shine. In the apps it follows the page's real loading progress.
- **After 6 s on a slow line:** *Slow connection. Still loading, hang on…* and a **While you wait** card with a tip that changes every 5.5 s, for example *"Exams can run with no internet at all and send their results when the line is back."* or *"Press Guides on any page and Doravo shows you how, step by step, on the real screen."*
- **After 35 s:** a **Try again** button (**Reload** on the website).
- The loading screen goes away when the page has **really drawn something**, not just when the network says it is finished, so there is no blank gap between the two.

People who have reduced motion turned on in their device settings get slower, calmer animation.

---

## 2. Website: what changed

| Change | Detail |
|---|---|
| **jsPDF loads only when needed** | The PDF library (127 KB compressed) was loaded with the first page because the table export button imported it. It now loads when someone first presses **PDF** (`src/utils/tableExport.js`). The first load went from about **390 KB to 257 KB** compressed (a third less), and on 3G that is several seconds sooner. |
| **Fonts no longer block the first paint** | The Inter font used to hold up the first paint while it downloaded. It now loads alongside the page, and the system font shows until it arrives (`index.html`). |
| **Loading screen** | `index.html`: styles in the page head, `window.__dvBootMount()`, and the markup in `<template id="dv-boot-tpl">`. It is placed in `#root`, and React replaces it when the app starts. |
| **Prerender guard fix** | `scripts/prerender-landing.mjs`. Vercel serves the prerendered home page for every app address. The guard empties the copy on app addresses such as `/login` and the dashboards, which left them blank. It now puts the loading screen in its place. The public pages (home, features, plans) are unchanged and still arrive ready-made for Google. |
| **Top progress bar** | `src/utils/navProgress.js` and `src/components/NavProgress.jsx`. The bar runs while a new page's code arrives (`PageFallback`) and while the requests the page makes in its first moments are in flight (`api.js`, `trackRequests`). Background prefetches don't count. The bar appears only after 120 ms, so fast pages never flash it. It starts at 30 %, creeps toward 90 % and runs to 100 % when everything has answered. A page that loads in steps (one answer, then the next request) keeps one bar going instead of restarting. |
| **Faster saved app on weak lines** | `public/lms-sw.js`: `shellWaitMs()`. |

**Tests:** new `npm run test:nav-progress` (7 tests); `test:offline` now has 15 (new: the 1.5 s weak-line wait). All frontend scripts pass: cache 25, offline 15, offline-school 19, guides 14, timetable-pdf 16, results-analytics 7, nav-progress 7. Backend suite **1830/1830** (unchanged).

**Checked in a browser on a slow line:**
- With every JS file held back 12 s, the loading screen was on screen after 0.37 s on `/login?source=app`. React replaced it when the code arrived.
- The landing page still arrives prerendered.
- The progress bar went 22 % → 95 % → gone in 0.7 s on a quick page. On a page making four 1.5 s requests in a row, it crept steadily and finished after the last answer.

---

## 3. Apps version 1.1.0

| | Android | Windows |
|---|---|---|
| Loading screen | `LoaderView.java`, drawn natively, so it shows before the web engine has even started | `app/loading.html` over the window in a `WebContentsView`; the window opens at once |
| Bar for later full page loads | `TopProgress.java` (3 dp) | `app/topbar.html` (3 px) |
| When the loading screen goes | Same check in both (`READY_JS`): the website's own loading screen has gone and the page shows content. The offline page counts too. | |
| Also | Window background `#F8FAFC` instead of maroon (no flash). The browser cache is used fully (`LOAD_DEFAULT`). Pages are drawn ahead of scrolling (`setOffscreenPreRaster`), and the page gets an important renderer priority. | Window background matches the loading screen. A developer-only `DORAVO_START_URL` for testing against a local slow server (ignored in the installed app). |
| Version | 1.1.0, versionCode 2, signed with the same release key (certificate `F0:B9:29:5D:…:2E:CD` checked) | 1.1.0 |
| Files | `Doravo-Core-1.1.0.apk` / `.aab` (0.2 MB) | `Doravo-Core-Setup-1.1.0.exe` (100 MB), `Doravo-Core-1.1.0-portable.exe` (99 MB) |
| Checked | `test/bridge_test.py` 9/9. The loading screen's drawing was checked frame by frame in light, slow-line and dark. | Run in Electron against a server that held the JS back 12 s. The window showed the loading screen at once, cycled the status lines and tips, then switched to the sign-in page with no blank moment. |

**Updating:** download the app again from www.doravocore.co.ke and install it over the old one. On Android it updates in place and keeps people signed in, because the key is the same. On Windows, run the new installer, or replace the portable file. The website shows version 1.1.0 (`APP_VERSION` in `src/config/landingContent.js`). The download buttons point to the new 1.1.0 files on Drive. The 1.0.0 files are still in the Drive folder, so the live site keeps working until you deploy; delete them afterwards.

SHA-256 checksums: `apps/release/SHA256SUMS.txt` (also on Drive).

---

## 4. Files

**Frontend (changed):** `index.html`, `scripts/prerender-landing.mjs`, `src/App.jsx`, `src/api.js`, `src/components/PageFallback.jsx`, `src/utils/tableExport.js`, `src/config/landingContent.js`, `public/lms-sw.js`, `public/downloads/Doravo-Core.apk`, `scripts/test-offline-pack.mjs`, `package.json` (test script).
**Frontend (new):** `src/utils/navProgress.js`, `src/components/NavProgress.jsx`, `scripts/test-nav-progress.mjs`.
**Apps (`apps/` in this zip):** Android `LoaderView.java` and `TopProgress.java` (new), plus changes to `MainActivity.java`, `themes.xml`, `colors.xml` and `app.properties`. Windows `app/loading.html` and `app/topbar.html` (new), plus changes to `app/main.js` and `package.json`. `README-APPS.md` explains how the loading screen works and how to test it on a slow line.
**Manual:** the apps chapter has the new file names, what the loading screen does, and how to update to 1.1.0.
