# Doravo Core apps 1.4.0 + website update 31

Sign-out that really clears, every sign-in starting at page one, phone and computer notifications with a counter,
less lag, our photo on the loading screen, and a loading screen that waits for the page's data.

## Website (update 31: deploy the frontend AND the backend)

| What | How it behaves | Where |
|---|---|---|
| One sign-out | Every sign-out (the buttons of all three portals, idle / 24-hour sign-out, an expired session, Unauthorized page, trial banner, Login / Complete profile / Force password "use another account") goes through one function. It clears the saved lists, the installed app's offline copy, a learner's offline packs, everything of the person in local storage **and** session storage, tells the app, and then *replaces* the page with the sign-in page (full load: nothing of the previous person stays in memory). Kept because they belong to the device: exam-mode schedule, offline-computer key, theme, sidebar width, install-banner "Not now", device ids for exams and check-in, and a learner's work still waiting to be sent. | `frontend/src/utils/signOut.js`, `utils/deviceKeep.js` |
| Back after sign-out | Every history entry carries the session it belongs to. Back (or Forward, or the browser's quick-back copy) into a page of another session never shows it: signed out → the **landing page**; signed in → this person's **own home page** (page one). Another tab signing out moves this tab to the sign-in page. | `frontend/src/utils/sessionHistory.js` (installed in `main.jsx` before the router) |
| Wrong-role pages | A page of another role (an old link, a bookmark) opens this person's home instead of "Unauthorized Access". The Unauthorized page also has **My home page**. | `App.jsx` ProtectedRoute |
| Less lag | Saving the app files for offline (students / teachers) waits until the phone is idle, skips data-saver / 2G, runs once per tab (a failed try waits 10 minutes) instead of on every screen, and fetches 2 files at a time instead of 4. | `components/InstallBanner.jsx`, `public/lms-sw.js` |
| Loading screen waits for data | `window.__doravoSettled()` says when the first page has opened *with its data* (no page request out, quiet for 450 ms). Both apps keep their loading screen until then (at most 15 s after the page first drew), so the dashboard appears complete instead of an empty page that fills in. | `utils/navProgress.js` (`settled`), `main.jsx` |
| App notifications (backend) | `POST /api/app-devices` (signed in) gives the app a device token `<school>.<48 hex>`; only its SHA-256 is stored (`AppDevices` table, created by itself at start-up; also `migrations/2026-12-08_app_devices.sql`). `GET /api/app-devices/feed?after=<id>` with `Authorization: Device <token>` answers `{unread, latestId, items}` (max 5 newest unread, never old ones on the first ask); every failure is the same 404; 20 asks a minute per token. `DELETE /api/app-devices` withdraws it. 10 devices per person, 90 days. Exam-only sessions cannot register. | `backend/utils/appDevices.js`, `routes/appDevices.js`, `server.js`, test `tests/u31AppDevices.test.js` |
| App bridge (frontend) | After sign-in the page registers the app (once per person, again after 30 days) and passes the token; the unread count of the bell goes to the app icon / taskbar; sign-in and sign-out tell the app to empty its Back list. Older apps simply ignore it. | `utils/nativeApp.js`, `hooks/useUnreadNotifications.js` |

## Android 1.4.0 (versionCode 5)

| What | How it behaves | Where |
|---|---|---|
| Notifications | New school notifications appear in the phone's notification centre (bell icon, maroon, the title and message, tap opens the right Notifications page). Checked every 15 minutes in the background (also after a restart of the phone), when the app is opened, and when the page's counter goes up. No Firebase / Google services needed. Android 13+ asks once after sign-in (never during an exam). | `Notifier.java`, `NotifyJob.java`, `NotifyRules.java`, `res/drawable/ic_notify.xml`, manifest |
| Counter on the icon | Every notification carries the unread count (`setNumber`), which is the number launchers show on the Doravo icon; reading everything removes them. | `Notifier.renumber`, `Notifier.badge` |
| Sign-in / sign-out | Sign-in: `clearHistory()`, the first page is page one. Sign-out: the token is withdrawn (also on the server), the notifications cleared, and the Back list emptied once the sign-in page has loaded. | `Bridge.signedIn / signedOut` |
| Lag | No `setOffscreenPreRaster` (it drew the whole page ahead and stuttered on 2 GB phones); the bridge script is sent once per page instead of on every progress step; cookies written to storage at most every 30 s (and when the app is left) instead of on every page; the ready check runs every 350 ms; the touch check does the cheap tests first; the colour watcher no longer reacts to every change inside `<head>`. The school server is woken while the loading screen shows. | `MainActivity`, `assets/doravo-bridge.js` |
| Loading screen | Our photo (the student in the Doravo uniform), faint (about 12 % in light, 9 % in dark), fills the screen behind the Doravo mark and spinner and fades in. It is inside the app (`res/drawable-nodpi/loading_photo.jpg`, 95 KB), so it shows at once offline. The screen waits for the page's data (see above). | `LoaderView.java` |

## Windows 1.4.0

| What | How it behaves | Where |
|---|---|---|
| Notifications | While Doravo is open, new school notifications pop up in Windows' notification centre every 2 minutes (click opens the right page); the window flashes on the taskbar when it is in the background. The token is kept encrypted with Windows' own protection. | `app/notifier.js`, `app/notify-core.js` (+ `test/notify-core.test.js`) |
| Counter on the taskbar | The unread count as a red badge on the taskbar button (1 to 9, 9+). | `setOverlayIcon`, `app/badges/*.png` |
| Website bridge | `window.DoravoDesktop` (sign-in / sign-out / badge / notifications / version) through `app/site-preload.js`; `main.js` accepts messages only from Doravo pages in the main window. | `site-preload.js`, `main.js` |
| Sign-in / sign-out | The Back list is emptied (`navigationHistory.clear()`), as on Android. | `main.js` |
| Lag | The top bar's shine runs only while a page loads (it ran all the time, even hidden); no spell checker in print views / letters / PDF windows; ready check every 350 ms. | `app/topbar.html`, `main.js` |
| Loading screen | Same faint photo behind the mark and spinner (`app/loading-photo.jpg`, inside the app), and it waits for the page's data. | `app/loading.html` |

## Not changed

Exams (`/take-assessment`, exam room, quizzes) keep their own flow; no app installs or asks for permissions there.
