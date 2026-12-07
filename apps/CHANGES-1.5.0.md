# Doravo Core apps 1.5.0 — Windows 1.5.0 and Android 1.5.0 (versionCode 6)

For website update 35, **Live Classes**. Watching a live lesson already worked in 1.4.x. These changes let teachers talk and share their screen from the apps, and let students speak when the teacher allows it.

## Windows (`apps/windows/app/main.js`)
- **Microphone:** Doravo pages may now use the microphone. Before, audio-only requests were refused.
- **Screen sharing:**
  - Added the `display-capture` permission and `session.setDisplayMediaRequestHandler`.
  - **Share screen** opens the Windows screen picker where Windows offers one (`useSystemPicker`). Otherwise it shares the first whole screen.
  - Only Doravo pages may ask, as for every other permission.
- Checked in Electron 45.6.1: the app starts and runs with the new handlers, and its 9 tests pass.

## Android (`apps/android`)
- **Manifest:** adds `RECORD_AUDIO` and `MODIFY_AUDIO_SETTINGS`. The phone asks the person only when a live lesson turns the microphone on.
- **`MainActivity.onPermissionRequest`:**
  - The page can now get the camera, the microphone, or both. Each is asked for once, and only on Doravo pages.
  - It grants what the phone allows (`grantWeb`). A refusal shows how to allow it in Settings.
- **Screen sharing:** an Android WebView cannot share the screen, so the website hides **Share screen** there. Teachers on phones teach with Notes and the Board.
- Compiled against android-36 `android.jar`; `bridge_test.py` 16/16.

## Release
`apps/windows/package.json` (1.4.1 → 1.5.0) and `apps/android/app.properties` (versionCode 5 → 6, versionName 1.5.0) are both raised. On push the workflow builds both apps. Installed apps download 1.5.0 in the background and install it as usual.
