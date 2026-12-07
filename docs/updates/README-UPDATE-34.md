# Update 34: Livelier dashboards, more notifications, lesson plans, bigger profile picture

Part of **Doravo Core V6** (V5 plus this update). There are no new environment variables and no new tables. Everything reads the existing tables, and each panel hides itself when its data is missing.

## 1. Dashboards
### Student dashboard (`/student`)
- **My progress**: the student's average in each of the last 10 assessments, with the class average as a dashed line and the change since the previous assessment.
- **Highlights**: overall average, strongest subject, the subject that needs more work, the most improved subject and the number of e-assessments done or awaiting results.
- **Subject averages**, sorted by subject code, and **How my marks spread** across the grade bands.
- **Attendance**: a ring showing the check-in rate for 10 weeks, plus weekly bars.
- **Fees**: a ring for the share paid, charged, paid and balance, and the payments of the last 6 months.
- **Fee lock**: if results are locked for unpaid fees (fee lock "results"), the marks panels show the lock message instead.

### Teacher dashboard (`/teacher/dashboard`)
- **Greeting** and a **New lesson plan** button.
- **Tiles**: scripts to mark, documents returned, learners below 50%, and attendance over 14 days. Each tile opens the matching page.
- **My classes**: the average of each class in the subject you teach it. Below it are **Grade spread** and **Marks trend** for the last 6 months.
- **Learners**: the top 5 learners and the learners who need support.
- **Professional documents**: counts by status for each kind, with a **New** lesson plan button. Also **Attendance of my classes**.
- The original assessment report is still there, under **Class performance**.

### Admin dashboard (`/dashboard`)
- **Quick buttons**: Students, Reports, **Fees** and **Send a notice**.
- **Waiting for you**: leave requests, profile changes, documents to review, assessments to approve, scripts awaiting marking and unmatched payments. Each one links to its page. The panels refresh every 2 minutes.
- **Fee collection**: 30 days of collections, a ring showing collected against charged, and a breakdown by channel over 90 days.
- **Enrolment**: by gender and by class.
- **Attendance**: 7 days, plus today's registers.
- **Performance by class**, and a **Mark spread** with subjects ranked from best to lowest.
- **Recent activity**.
- **Visibility**: a panel only shows if the user can open its page. Sub-admins therefore see only their own panels, and switched-off modules stay hidden.

### API
`GET /api/dashboard/student | /teacher | /admin` (`backend/routes/dashboards.js`, helpers in `utils/dashboardStats.js`).
- Each block is computed on its own. If one fails, that block is returned as `null` and the panel hides.
- Responses are sent with `Cache-Control: no-store`.
- Students can only read their own dashboard. The admin dashboard is closed to students, teachers and exam-only accounts.

## 2. In-app notifications
Each notification links to its page and also reaches the phone apps.

| Event | Who is told |
|---|---|
| Marks saved (`/api/marks/save`) | the students concerned: "New marks posted" |
| Timetable version or exam timetable published | the students of those classes, and the teachers |
| Main-exam timetable published | the classes and the teachers |
| Check-in register opened | the students of the session's classes |
| Profile change request: new / approved / rejected | the office / the student |
| Meal card issued, suspended, disabled, reactivated | the card owner |
| Professional document submitted | the reviewers for that subject, or the office if no reviewer is set |
| Professional document commented on, approved, returned | the teacher |
| Teacher replies on a submitted document | the reviewers |
| Teacher asks the office to buy a marketplace item | the office (page "Marketplace") |

New helpers in `utils/notify.js`: `officeRecipients(pool, page)`, `notifyOffice`, `notifyClasses`, `studentsOfClasses`, `allTeachers` and `notifyAllTeachers`.
- Notifications are best-effort. They never block or fail the action itself.

## 3. Lesson plans in Professional documents
- **My documents tabs**: All, Schemes of work, **Lesson plans** and Records of work. Each tab shows its count for the selected term.
- **New lesson plan** (next to New scheme of work, and on the teacher dashboard) has three ways to start:
  - **From the curriculum**: choose a design and a topic (sub strand). Its outcomes, inquiry questions and experiences are filled in.
  - **From my scheme of work**: choose a scheme and a lesson. This is the same as the **Plan** button on a scheme row, which now has a hint above the table.
  - **Blank**: your school type's lesson plan format, with an optional topic.
- Backend: `POST /api/prof-docs/docs` with `kind: "lesson_plan"` creates a standalone plan, from `designKey` + `subNo`, from `topic`, or blank.

## 4. Other changes
- **Profile picture**: the top-right picture is bigger (42 px) and so is the sidebar picture (38 px).
- **`/api/stats` fix**: it now returns `roles` as `[{role, count}]`, so **Accounts by role** fills in again.
- **Message colours**: green "Saved / Approved / Submitted" messages were showing in the red error style. `.dc-alert[data-tone]` now has success, info and warning colours.
- **Guides** (4 new):
  - Start a lesson plan on its own
  - Read your dashboard (teacher)
  - Read your progress (student)
  - Read the school dashboard (admin)
- **Manual v7**:
  - The dashboard, teacher, student, professional documents and notifications chapters are updated, with new screenshots.
  - The professional-documents screenshots that were missing are back.

## Checks
- Backend: 1869/1869 tests pass, including the new `u34Dashboards.test.js` and the extra notification tests in `u27ProfDocs.test.js`.
- Frontend: the build, UI rules, import check and guides tests (18/18) all pass.
- The dashboards and the lesson-plan flow were exercised in a browser against stubbed data and the real Professional Documents router.
