# Doravo offline school server — GitHub source build

The generic Windows x64 template is built from `source/` by GitHub Actions. It is **not** checked in and is not for direct distribution to schools: it refuses to run without a signed, school-specific configuration. The private signing key is never included.

## Build locally

- Go **1.24.4**, Python 3 and Node 18+ are required.
- From the repository root: `node apps/offline-server/prepare-template.mjs --build`.
- The script downloads and verifies the pinned official Node Windows runtime, runs the Go tests, builds the PE and verifies SHA-256 `d09d0356d6f82db6af649d028a282be20c24770964fea9a963f63e883777c8ae` (39,382,016 bytes).
- It stages identical copies in `apps/android/assets/`, `apps/windows/resources/`, `apps/kiosk/resources/` and `apps/offline-server/`. Those generated files are ignored by Git.
- `node apps/offline-server/prepare-template.mjs --check` verifies all four copies; `--stage` copies a previously built/downloaded template into all native apps.

## GitHub Actions

- `Build offline school-server template` publishes `Doravo-School-Server-template-v1.exe` to the immutable prerelease tag `school-server-template-v1`. It does not replace the latest app release. The workflow refuses to overwrite a different checksum; create a new template version if source changes require a new binary.
- `Release the apps` builds the template once, passes it to the Android, Windows and kiosk jobs, and also attaches it to the app release. No prebuilt app or template is committed.
- The website build downloads the verified template from the dedicated GitHub prerelease and copies it to `frontend/public/downloads/`, so the browser can fetch it from the website rather than through the API timeout path. Run the template workflow before deploying the website from a clean checkout.

`source/` is the standalone copy used by GitHub. If you also maintain the website/backend monorepo, keep it synchronized with `backend/services/offlineExams/school-server/`; the source ZIP includes both when the full project is selected. The public verification key is included; the matching private key is not.
