# Doravo Core Android app 1.6.0 (versionCode 7)

For website update 77. **Android only**; the Windows app stays at 1.5.0.

## One fingerprint or face scan and you are in
- **Why it did not work before:** inside the app, the website's "Sign in with fingerprint / face" used website passkeys (WebAuthn), and an Android WebView has none. It failed every time.
- **Now the app has its own sign-in key** (`BioKey.java`):
  - An EC P-256 key pair is kept in the phone's secure hardware (Android Keystore). The private key never leaves the phone.
  - Android lets the app use the key only after a fingerprint, a face scan that Android rates **strong**, or the phone's PIN / pattern / password (the backup). The scan is valid for 20 seconds.
  - The server keeps only the public key and checks the signature of a one-time, 5-minute challenge (`backend/routes/appKey.js`).
  - If the fingerprints or the screen lock change, Android deletes the key. The app then asks for the password once and offers to turn the scan on again.
- **Turning it on:** after a password sign-in in the app, the existing "Sign in faster next time" offer (or Profile ▸ Security ▸ Fingerprint / face sign-in) asks for one scan. One key per phone (the last account that turned it on).
- **Signing in:** the login page in the app starts the scan by itself when this phone has a key, so one scan signs the person in. It does not start by itself right after the person pressed **Sign out**; the **Sign in with fingerprint or face** button stays.
- **Confirm it's you** (before payments, password changes and other sensitive steps) uses the same scan in the app.

## App lock
- While someone is signed in, Doravo opens with **Doravo is locked** and the fingerprint / face prompt. It asks again when the app comes back after **more than 3 minutes** away.
- Back on the lock screen leaves the app. Nothing behind the lock can be seen or pressed.
- There is no lock on the sign-in page, after Sign out, in exam-only sessions, or on a phone with no screen lock.
- The 30-day sign-in is unchanged. People signed in before 1.6.0 get the lock from their first start of 1.6.0 (the page reports the session with `session()`).

## Quiet offline mode (website update 77)
- The **"You are offline…"** and **"Back online"** bottom messages are gone. Pages opened before still work offline, and the offline page still reconnects by itself.
- The loading screen's slow-network line now reads **"Still loading, hang on…"** instead of "Slow connection…".

## Bridge (`window.DoravoNative`, Doravo pages only)
- `bioInfo()` returns `{ok, key}`.
- `bioEnrol(id, text)` and `bioSign(id, text)` answer through `window.__doravoBio(id, json)`.
- `bioForget()` deletes the key; `session(signedIn)` reports whether someone is signed in.
- Only text that starts with `doravo-app-key|` is signed, and never for a pop-up window.

## Files
- `src/.../BioKey.java` (new).
- `MainActivity.java`: lock screen, prompt, bridge, offline messages removed.
- `LoaderView.java`.
- `AndroidManifest.xml`: `USE_BIOMETRIC`.
- `app.properties`: versionCode 6 → 7, versionName 1.6.0.

## Checks
- `build.sh` compiles against android-36 and builds `Doravo-Core-1.6.0.apk` and `.aab`.
- A Java P-256 / SHA256withECDSA signature (the same format Android Keystore gives) is accepted by `backend/utils/appKey.js` only for its own purpose and challenge.
- Not yet tried on a real phone: this sandbox has no emulator. Check fingerprint, face, the PIN backup and the 3-minute lock on one phone before the wider roll-out.
