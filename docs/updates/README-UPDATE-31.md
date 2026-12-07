# Update 31 (website) + apps 1.4.0 — December 2026

Full list and file map: `apps/CHANGES-1.4.0.md`.

1. **Sign-out clears everything.** One sign-out for every role (`frontend/src/utils/signOut.js`); the page is replaced
   by the sign-in page with a full load. Back after sign-out shows the landing page.
2. **Every sign-in is page one.** History entries carry their session (`utils/sessionHistory.js`); Back into another
   person's pages goes to the landing page (signed out) or this person's home (signed in). Another role's page opens
   your own home instead of Unauthorized.
3. **Notifications in the apps** with a counter on the app icon (Android) / taskbar (Windows). Backend:
   `/api/app-devices` (register, feed, revoke), table `AppDevices` created by itself at start-up.
4. **Less lag** in the apps and on the site (offline file saving deferred and slower; Android pre-raster off, bridge
   once per page, fewer cookie writes; Windows top-bar shine only while loading).
5. **Loading screen**: our photo faint behind the mark and spinner (saved inside the apps), and it stays until the
   dashboard's data has arrived (`window.__doravoSettled`, at most 15 s after the page drew).

Deploy: backend (Render) **and** frontend (Vercel). Pushing `apps/android/app.properties` (1.4.0 / 5) and
`apps/windows/package.json` (1.4.0) to main builds and releases v1.4.0 by itself; installed apps update themselves.

Tests: backend 1840, frontend session 12 (new) + nav-progress 8, Android bridge 16 + NotifierRules 5 + UpdaterRules 6,
Windows 20 (incl. notify-core 9).
