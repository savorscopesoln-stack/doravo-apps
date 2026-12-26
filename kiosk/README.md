# Doravo Exam Kiosk 1.0.0 — Windows x64

A separate, configurable Windows exam browser for Doravo. It is not Safe Exam Browser (SEB); SEB remains supported. The portable EXE needs Windows 10/11 x64, does not require administrator rights or installation, and is not Authenticode signed.

## Run

1. Open `Doravo-Exam-Kiosk-1.0.0.exe` (the public release alias is `Doravo-Exam-Kiosk.exe`).
2. Enter a school website/exam link, or use the default `https://www.doravocore.co.ke/take-assessment`.
3. Optionally enter the API URL ending in `/api`, the school LAN URL, its certificate SHA-256, and extra allowed HTTPS sites.
4. Set an invigilator quit password, save settings and choose **Start Doravo exams** or **Start LAN exams**. The toolbar provides reload (if enabled), a clock (if enabled) and Quit.

A school can import/export a JSON file from the setup page. Put `doravo-kiosk.json` beside the EXE to import automatically, or run `Doravo-Exam-Kiosk-1.0.0.exe --config="C:\path\doravo-kiosk.json"`. Use `--start` to start immediately, or set `autoStart: true`. Settings persist per Windows user. Passwords are stored as SHA-256 hashes; no plaintext password is exported. The cloud/LAN exam policy can provide a quit-password hash and override reload, clock, spelling and LAN internet blocking.

Example (edit the school values):

```json
{
  "school": "Example School",
  "startUrl": "https://www.doravocore.co.ke/take-assessment",
  "apiUrl": "https://www.doravocore.co.ke/api",
  "lanUrl": "https://192.168.1.20:8443",
  "lanCertSha256": "",
  "allowedSites": [],
  "fullscreen": true,
  "blockInternet": false,
  "reload": true,
  "clock": true,
  "spellcheck": false,
  "clipboard": false,
  "camera": true,
  "microphone": false,
  "autoStart": false
}
```

## Exam security

- The kiosk signs an installation-specific Ed25519 key for each school/assessment and signs exam requests. The installation private key stays on the computer. The platform and LAN server validate tenant, assessment, exact URL, time and replay. This is software client proof, not hardware attestation.
- The kiosk restricts ordinary navigation, popups, developer tools, printing, clipboard by default, and display capture; fullscreen is configurable. It cannot prevent Windows security shortcuts, administrator access, a second physical device or a modified executable. Keep an invigilator present.
- Cloud enrollment needs the same `LAN_SIGNING_PRIVATE_KEY` as the offline server template. Without that backend secret, cloud enrollment returns a clear configuration error; LAN enrollment uses its own server key.
- The generic offline server template is bundled as `resources/Doravo-School-Server-template.exe`. The native school-server save API combines it with a signed configuration; it never requests a second 39 MB download in the kiosk.

## Build and tests

Use Node 22.12+ (Electron 45 requires it):

```bash
npm ci
npm test
ELECTRON_BUILDER_COMPRESSION_LEVEL=5 npm run dist
```

The output is `out/Doravo-Exam-Kiosk-1.0.0.exe`. The build disables Authenticode signing but retains icon and resources. The portable outer NSIS stub is 32-bit; the packaged Electron application is x64. No native Windows kiosk runtime test is claimed; the package, unit tests and embedded resource were checked separately.
