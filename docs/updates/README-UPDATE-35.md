# Update 35: Live Classes (sold separately)

Part of **Doravo Core V7** (V6 plus this update, plus apps 1.5.0). Teachers teach live online: camera, voice, screen sharing, notes shown page by page, a whiteboard, chat with questions, polls, raised hands and automatic attendance. Students watch and take part from a phone or computer.

It is a **module, not core**. Schools that buy it use it for free. Sole teachers sell their own classes to the public and Doravo keeps **20%** (the teacher gets **80%**).

## 1. Who uses it
| Who | Where | What they do |
|---|---|---|
| School teacher | Teacher portal, **Live Classes** (`/teacher/live`) | Creates school classrooms (free) for chosen classes or students, adds notes, schedules lessons (once or weekly) or teaches now, takes attendance, opens the recap. |
| School student | Student portal, **Live Classes** (`/student/live`) | Joins their teachers' lessons, opens recaps, and can also buy public classes with the school login. |
| School office | Admin, **Live Classes** (`/live`) | Lessons and classrooms of the last 60 days, **Observe** (sits in silently on a live lesson), attendance per lesson, and PDF/CSV export with the letterhead. |
| Sole teacher (creator) | `/contribute`, tab **Live classes** | A verified marketplace contributor sets a price (once, monthly or per lesson), an optional free trial lesson and a seat limit, and sees earnings. |
| Public learner | `/learn` | Browses the catalogue, signs up with a phone number, pays with M-Pesa, joins, rates the class, and sees notices and payments under **My classes** (`/learn/my`). |
| Doravo (Finance) | Finance, **Live classes** | Overview, classes (suspend), orders (confirm with receipt, refund), monthly payouts, settings (commission, hold days, minimum payout, price range) and the audit log. |

## 2. How video works (plain words)
- **Path:** teacher → **LiveKit** relay (an SFU) → each student. The teacher uploads one stream and the relay copies it to every student, so 5 or 300 students cost the teacher the same upload.
- **Why a relay:** sending a separate copy to every student from the teacher's own computer (peer-to-peer) breaks after a handful of students. Render, where the API runs, cannot carry live video (no UDP), so video goes through LiveKit. The Doravo API only issues short tickets (tokens) that say who may join which lesson, and whether they may speak.
- **Nothing is recorded.** Doravo keeps the notes, the attendance and a light **recap** (board pages, chat and poll results), saved when the teacher ends the lesson.
- **Students join watch-only.** They can speak or use the camera only after the teacher allows it (raised hand → **Let speak**).

### Why it beats Zoom/Teams on Kenyan connections
- **Data saver:** turns other cameras off and asks for a lighter screen. Sound, notes and board stay sharp.
- **Notes are drawn on each device.** The PDF or picture opens on the student's phone, and only "page 4" travels over the network, not a video of the page.
- **The whiteboard is sent as pen strokes (data), not video.** It is crisp at any zoom and uses almost no bundles.
- **Simulcast and adaptive streams:** each student gets the quality their line can carry.
- **Waiting room that joins by itself:** a student who opens the lesson early is let in the moment the teacher starts.
- **Calendar file** (`.ics`) for every lesson, plus reminders 15 minutes before (in-app notices and the existing notification channels).

## 3. Set up (once)
1. **LiveKit.** Create a free project at <https://cloud.livekit.io> (or self-host `livekit-server`). On Render (backend), add:
   ```
   LIVEKIT_URL=wss://<your-project>.livekit.cloud
   LIVEKIT_API_KEY=API...
   LIVEKIT_API_SECRET=...
   ```
   Until these are set, everything else works but the **Join** buttons explain that video is not set up yet. To self-host later, change only these three values.
2. **Optional:**
   - `LIVE_DB_TENANT` is the database that holds the `live_*` tables. It defaults to `MARKET_DB_TENANT`, then to the default database.
   - `LIVE_REMINDERS=0` switches off the 15-minute reminders.
3. **Payments** reuse the marketplace paybill (pseudo-school `market`, update 33). Nothing new to set. The account reference is `DCL<order>`, and the callback goes to `/api/live/hooks/stk/<token>`.
4. **Tables.** 13 `live_*` tables create themselves on first use (`utils/live/schema.js`). Notes are stored in the database, so they survive Render redeploys.
5. **Switch it on for a school:** Finance → the school → Modules → **Live Classes**. It is sold separately and is not part of any plan.

## 4. Money rules
- Commission **20%** (Finance can change it). The teacher's 80% is held for **3 days** (the refund window), then paid every month once it reaches **KSh 500**. Below that it carries over.
- Prices from KSh 50 to KSh 50,000. Billing can be once, monthly (renewing extends from the current expiry) or per lesson. One free trial lesson per learner per class if the teacher allows it.
- A refund revokes access and reverses the held earning. It is refused if the teacher has already been paid for that sale.
- School classrooms are always free. Schools pay only for the module.

## 5. Files
**Backend**
- `utils/live/rules.js`, `livekit.js`, `schema.js` and `service.js`.
- `routes/live.js` (`/api/live/...`) and `routes/liveHooks.js` (M-Pesa).
- `server.js`, `moduleRegistry.js` (`live`, `soldSeparately`) and `pages.js` ("Live Classes").
- Tests: `tests/u35LiveClasses.test.js` (18).

**Frontend**
- `components/live/*`: `LiveRoom`, `Whiteboard`, `NotesStage`, `LiveManager`, `LearnParts`, `LiveParts`, `LiveDesk` and `liveUtil`.
- `pages/live/*`: `LiveRoomPage`, `TeacherLive`, `StudentLive`, `AdminLive` and `LearnPortal`.
- Routes in `App.jsx` and `lazyPages.js`.
- Menus: `moduleHubs`, `permissions`, `componentAccess`, the teacher and student layouts, and `navbarRoutes`.
- Finance desk button. The **Live classes** tab in `ContributorPortal`.
- Report Centre entry. 3 guides.
- Feature page `/features/live-classes`. `/learn` in the sitemap. Footer links.
- New dependencies: `livekit-client`, `pdfjs-dist@4.10.38`.

**Apps 1.5.0** (see `apps/CHANGES-1.5.0.md`)
- **Windows:** allows the microphone and screen sharing on Doravo pages.
- **Android:** asks for the microphone (`RECORD_AUDIO`) when a lesson needs it.
- Phones cannot share a screen, so the button is hidden there. Teachers on phones teach with the Notes and the Board.

## 6. Checks
- Backend: **1887/1887** tests pass.
- Frontend: `npm run build` OK. `check:ui`, `check:imports` (408 files) and guides (18/18) pass.
- End-to-end: two browsers on a real LiveKit server. The teacher's camera and audio reached the student, and chat went both ways.
- Every new page was rendered with a mocked API and showed no errors.
- **Not verified:**
  - The SQL ran only against the mocked pool, not a real SQL Server.
  - M-Pesa was not tested against Safaricom.
  - LiveKit Cloud was not used: the test used a local LiveKit server.
