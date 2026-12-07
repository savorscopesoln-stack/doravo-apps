# Doravo Core apps 1.3.0: native polish

Only the app shells changed (Android and Windows). The website is the same, except that the landing
page's Download the apps section now shows the version of each app in the newest GitHub release.

## Android (versionCode 4)

| What | How it behaves | Where |
|---|---|---|
| Pull to refresh | At the top of a page, pull down: a disc with a growing arc follows the finger (with resistance), a haptic tick at the line, spins while the page reloads. Not on exam/quiz pages, inside a scrolled list, with a dialog open, after typing on the page, while pinch-zooming, or over the loading/update screens and print window. On the offline page it reconnects. | `PullRefresh.java`, `doravo-bridge.js` (`pullable`), `MainActivity.refreshPage` |
| Messages | A rounded bar slides up from the bottom (tick, !, cloud or i badge), one optional action (**Open** for saved files), swipe sideways to dismiss, read out by TalkBack. Replaces every Android toast. | `Snack.java` |
| Haptics | Pull line, refresh, file saved / failed, long press, buttons; `navigator.vibrate()` from the site (QR scanner) becomes a haptic tick. No vibration permission. | `Ui.haptic`, bridge `haptic` |
| Bars follow the page | Status bar = the page's `theme-color` (maroon in light, `#0F1115` in dark), navigation bar = white or dark, icons light or dark to match, colour changes fade over 320 ms. Loading/update/offline screens use the screen colour. Android 15+: painted by the root `Shell`. | `MainActivity.refreshBars`, bridge `chrome` |
| Light and dark | Snack, pull disc, progress bars, update screen, print window and link menu follow the page theme live. | `Ui.Palette` |
| Print window | Slides up (340 ms, emphasized curve), page title, ✕ Close, **Print / PDF** pill, own progress bar; slides away on close. Android 14+: shrinks and moves with the predictive Back gesture. | `openPopup`, `BackAnim` |
| Back | Android 13+: the app only takes Back while there is something to go back to, so Android's predictive back-to-home animation works on the first page. | `updateBack` |
| Link menu | Hold a link: sheet with Open / Copy link / Share link. | `Sheet.java`, `linkMenu` |
| Full-screen video | Videos can go full screen (immersive); Back leaves it. | `onShowCustomView` |
| Network | "You are offline" bar when the connection drops, "Back online" when it returns; the offline page reconnects by itself when a network appears. | `watchNetwork` |
| Offline page | Animated illustration, light/dark, **Try again** with a spinner, automatic retry countdown (8, 15, 30, 60 s), checklist; retries the address that failed. | `assets/offline.html` (from `tools/make_offline.py`) |
| Update screen | Light/dark, Doravo mark breathing inside a spinning ring while installing, version chip (1.2.0 → 1.3.0), pill button, fades in. | `buildGate` |
| Loading screen | Opens out (fade + 5% grow) into the page; Try again is an outlined pill that fades in. First frame and splash match the loading colour. | `pageReady`, `LoaderView`, `res/values*/themes.xml` |

## Windows

| What | How it behaves | Where |
|---|---|---|
| Find in page | Ctrl+F (Edit menu, right-click on a selection): a box at the top right, live match count ("3 of 12"), Enter / Shift+Enter / F3, Esc closes. | `app/find.html`, `app/find-preload.js`, `main.js` |
| Window place | Saved place is used only if it is on a screen (second screen unplugged → centred on the main screen; too big → shrunk). | `app/window-state.js` (+ test) |
| Zoom | Ctrl+wheel works in half steps; the zoom is kept for next time. | `zoom-changed`, `window-state.zoomLevel` |
| Theme | Title bar, menus and window colour follow the page's light/dark theme as it changes. | `applyTheme`, `THEME_WATCH_JS` |
| Downloads | Progress on the taskbar button; the button flashes when a download finishes in the background. | `setUpSession` |
| Mouse buttons | Back / forward mouse buttons navigate. | `app-command` |
| Menus | Ctrl+J Downloads folder, Ctrl+R / Ctrl+Shift+R reload, Help > Check for updates (up to date / downloading / ready / offline), Help > Keyboard shortcuts; richer right-click menu (Forward, Find, Copy image, Save image). | `main.js`, `updater.checkForUpdatesNow` |
| Offline page | Same design as Android; retries the address that failed. | `app/offline.html` |
| Loading / top bar | Loading screen opens out into the page; the top bar has a moving glint. | `main.js`, `app/topbar.html` |

## Release

Raise the versions (done: `android/app.properties` 1.3.0 / versionCode 4, `windows/package.json` 1.3.0), push to main; the workflow builds both and publishes v1.3.0. The release notes end with `App versions: Android 1.3.0, Windows 1.3.0.`
