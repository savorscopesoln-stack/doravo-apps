# Doravo Core for Windows 1.4.1 (Android unchanged, stays 1.4.0)

## Fixed
- **"A JavaScript error occurred in the main process – TypeError: Cannot read properties of undefined (reading 'isDestroyed') at BrowserWindow.fit"**.
  It appeared when the window changed size (maximise, restore, snap, dragging the edge, moving to another screen) after the loading screen had closed.
  - **Cause:** in Electron 30+, once the loading screen's page is closed, its view reports `webContents` as `undefined`. The resize handler still called `loader.webContents.isDestroyed()`.
  - **Fix:** all side views (loading screen, top bar, find bar) are now checked through `viewWc()` / `viewAlive()`, and the resize handler stops touching the loading screen once it is gone.
  - **How it was checked:** reproduced in Electron 45.6.1 (the old code throws on the first resize after loading) and confirmed fixed with the same test.
- **Safety net:** any other unexpected main-process error is written to `%APPDATA%\Doravo Core\main-errors.log` instead of stopping the app with an error box.

## Release
Only `apps/windows/package.json` is raised (1.4.0 → 1.4.1). On push, the workflow builds Windows only and copies the Android 1.4.0 files into the new release. Installed Windows apps download 1.4.1 in the background and install it when closed.
