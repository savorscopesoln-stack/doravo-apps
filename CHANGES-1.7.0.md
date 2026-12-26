# Doravo Core apps 1.7.0 — offline school-server bundling

- Android: versionCode 8, versionName 1.7.0. Windows: 1.7.0. Both native apps now bundle the generic Windows school-server template so an authenticated school admin can obtain a personalized EXE without downloading the 39 MB template again from the browser.
- The website asks `/api/local-sync/school-server/configure` for only the signed school-specific envelope. The native Windows app and Android bridge append it to their bundled template and save the configured EXE. The ordinary browser still downloads the complete EXE from `/api/local-sync/school-server/download`.
- Android saves to `Downloads/Doravo` through MediaStore on Android 10+ and to public or app-specific Downloads on older versions. The native save reports success/error asynchronously. Windows opens a save dialog and preserves the school-specific filename.
- The separate Doravo Exam Kiosk 1.0.0 also bundles the same generic template and supports native school-server saving.
- The production Android release key was not supplied. The included `Doravo-Core-1.7.0-debug.apk` is a local verification build signed with a temporary test key, not installable as an update to the published app. Use the real Doravo release key in CI before distributing Android 1.7.0.
- Windows portable is unsigned. The regular Windows NSIS installer is not included in this cumulative archive; the portable build is verified separately. The existing Android 1.6.0 APK remains only as the original reference artifact.
