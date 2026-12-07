# Update 32 — your photo instead of initials (website and apps)

Builds on update 31 (apps 1.4.0); this zip contains update 31 as well.

## What changed
- The round avatar beside your name (bottom of the menu) now shows the person's **profile photo**; initials stay as the fallback.
- New: the same avatar sits at the **top right of every page** (tap it to open the profile). On phones this is the one that is always visible.
- A 96 px copy of the photo is kept on the device (`dv:me-photo`), so the face shows instantly on every load and offline in the apps. It is wiped at sign-out with everything else.
- The photo is refreshed once per page load from `GET /api/me/photo`, so a photo the office adds (admissions, passport step) appears without signing in again.
- Uploading a new photo on Student / Teacher Profile updates every avatar on the screen immediately.
- Office accounts (admin, module admin, sub-admins) can now add / replace / remove a photo on **My account** (`/profile`).

## Files
- backend/routes/myPhoto.js — GET (anyone, own row only) / PUT / DELETE (office accounts) `/api/me/photo`
- backend/server.js — mount after /api/app-devices
- backend/utils/ensureSchema.js — `Users.photoUrl NVARCHAR(500) NULL` (created automatically)
- backend/tests/u32MyPhoto.test.js (+ tests/run-all.js) — 3 tests; backend suite 1843 / 0
- frontend/src/utils/profilePhoto.js — useMyPhoto(), setMyPhoto(), thumbnail
- frontend/src/components/dashboard/DashboardKit.jsx — `Avatar`, top-bar avatar button, AppShell uses useMyPhoto()
- frontend/src/components/ProfilePhotoCard.jsx, pages/AccountSecurity.jsx — office photo card
- frontend/src/pages/Student/StudentProfile.jsx, pages/teacher/TeacherProfile.jsx — call setMyPhoto() after upload

No app rebuild is needed: the apps show the live site. Tested in Chromium (desktop + 390 px phone): photo from the API,
thumbnail with photos unreachable, sign-out wipes it, admin upload / remove, no page errors.
