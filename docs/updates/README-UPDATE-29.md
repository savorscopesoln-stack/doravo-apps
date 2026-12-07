# Doravo Core — Update 29: guides for the pages inside pages

Includes everything in updates 16–28. Copy the `frontend/` folder over your project, keeping the folder structure, then **redeploy the frontend**. Nothing in the backend changed; redeploying it is not needed.

**Database:** nothing to run. **New packages:** none. **Apps:** no new version needed. The Android and Windows apps (1.1.0) open the website, so they get the new guides as soon as the frontend is deployed.

Until now the interactive guides covered every page in the menu, but not the pages you open from **inside** another page: one main examination and its tabs, an e-assessment's questions, submissions and marking screen, a course's certificates, a learner's marked paper, and so on. On those pages, pressing **Guides** showed nothing under *For the page you were on*.

This update adds:
1. **19 new guides** for those pages (133 guides in all).
2. **Guides on deep pages.** Press **Guides** on one of these pages: its guides are listed first, and **Show me** / **Guide me** start right on that page.

---

## 1. The new guides

| Portal | Guide | Where it runs |
|---|---|---|
| Admin | Add subjects and papers to a main examination | One examination › **Subjects**: add a subject or paper, draft / scheduled / done, date and time, online paper or last day for marks, room |
| Admin | Give extra time, replay or close a paper | One examination › Subjects: **Schedule**, **Add time**, **Replay paper**, **Change Paper** / online or paper, **Mark done** |
| Admin | Publish a main examination's timetable | One examination › **Timetable**: List or Calendar, **Timetable PDF**, the exam code for the local exam server, **Publish Timetable** / Revert to Draft |
| Admin | Check a main examination's candidates | One examination › **Candidates**: the counts, search, one candidate's subjects |
| Admin | See each class's marks in a main examination | One examination › **Results**: pick a class, filter, the marks table |
| Admin | Print a main examination's reports | One examination › **Reports**: report type, class / subject / candidate, View, PDF / Excel, **Subject codes & key** |
| Admin | Edit, archive or delete a main examination | One examination › **Settings** and **Audit log** |
| Admin | Add questions to an online exam | E-Assessments › the questions button on an assessment: multiple choice and essay, marks, options or marking guide, pictures, **Import from a Word document**, Question bank |
| Admin | Sign in with fingerprint or face | Your name at the bottom of the menu › **My account** (new *My account* group for admins) |
| Teacher | Add questions to my online exam | E-Assessments › **Questions** (same steps as the admin guide) |
| Teacher | See who submitted and ask for a remark | E-Assessments › **Submissions**: search, status, camera photos, **Request remark**, Export PDF |
| Teacher | Mark essay answers | E-Assessments › **Mark submissions**: Live marking, the answer queue, score and quick marks, feedback, **Mark and next**, Progress, Flags |
| Teacher | Watch my department's courses | My courses › **Department view** (heads of department): Courses, Staff activity, Moderation, Grade summaries |
| Teacher | Issue course certificates and badges | My courses › Gradebook › **Certificates and badges**: Check who qualifies, Issue certificates, create and award badges |
| Teacher | See outcome mastery for a course | My courses › **Outcome mastery** |
| Student | See my marked exam paper | Results summary › an online paper: your answers, marks, the teacher's remarks and the model answer |
| Student | Follow a learning path and see my outcomes | A course › **My outcomes** and **Learning paths** |
| Student | Review a classmate's work | A course › **Peer review**: start a review, the form, Submit review, feedback on your own work |
| Student | Keep lessons for when I am offline | A course › **Offline lessons**: Download / Update, Remove from this device |

The main examination page already had *Read the examination analysis* (update 26). Now every one of its nine tabs is covered.

As always, nothing is saved for anyone. **Show me** stops at the last button (Add Subject, Publish Timetable, Save Changes, Add question, Mark and next, Issue certificates, Submit review…) and leaves it to the person. The only button it presses on these screens that talks to the server is **Check who qualifies**, which only counts and issues nothing.

## 2. Guides on pages outside the menu

**Before:** on `/main-exams/12`, `/teacher/courses/5/gradebook` or `/teacher/e-assessments/3/submissions`, the Guides page listed nothing for the page, because it only matched menu pages exactly.

**Now:**
- **For the page you were on** lists the guides for that page. For example, on one examination it lists all eight examination guides, and on a course's Quizzes page it lists *Make quizzes and a question bank*.
- **Show me** and **Guide me** take you **straight back to that page** and start at the first thing to do there. The steps that would only walk you there (open the menu, press the examination, press the course chip) are skipped. So a teacher on the submissions page starts at *Find a student*, not at the menu.
- Started from the main Guides list, every guide still walks you there from the menu, as before.
- The same works for the earlier course guides. A teacher on a course's Lessons, Enrolments, Assignments, Marking, Questions, Rubrics, Gradebook, Announcements, Discussions or Learning paths page, or a student on a course's Lessons, Assignments, Quizzes or Help page, starts right there.

How it works, for developers:
- A step that presses a link into a page outside the menu now says which page it opens, for example `open: "/main-exams/:id"` (`:x` = any one part of the address, `*` = the rest).
- An optional `pages: [...]` lists other pages a guide is about.
- `guideEngine.js` has `matchPage`, `leadSkip`, `guideCovers` and `startsOn`. The player (`GuideOverlay.jsx`) skips a leading step when `leadSkip` says the person is already where it leads.
- The header of `guides/guides.js` and `guides/guidesDeep.js` explain the format.

## 3. Files

```
frontend/src/guides/guidesDeep.js        NEW  the 19 guides, plus extra pages for earlier guides
frontend/src/guides/guides.js            adds them; documents open / pages; admin "My account" group
frontend/src/guides/guidesMore.js        course chip / Open course steps say which page they open
frontend/src/guides/guideEngine.js       matchPage, leadSkip, guideCovers, startsOn
frontend/src/guides/GuideOverlay.jsx     skips the lead-in steps on a deep page
frontend/src/pages/Guides.jsx            "For the page you were on" for deep pages; starts there; 3 new icons
frontend/scripts/test-guides.mjs         4 new tests (18 in all)
```

## 4. Checks run

- `npm run test:guides`: **18/18**. The 4 new tests check:
  - the page patterns;
  - that every `open` and `pages` entry is a real route in `App.jsx` and every `open` step is a safe press;
  - that only the lead-in steps are skipped;
  - that the deep pages (one examination, the e-assessment questions / submissions / marking pages, the department view, the guardian links, the marked paper, `/profile`, `/student/dashboard`) each have a guide under *For the page you were on*. One added check: a student on one course page (for example Quizzes) skips the course steps, while one on another course page does not.
- All frontend tests: **111 passed**:

  | Suite | Passed |
  |---|---|
  | api-cache | 25 |
  | offline-pack | 15 |
  | offline-school | 19 |
  | guides | 18 |
  | timetable-pdf | 16 |
  | results-analytics | 7 |
  | nav-progress | 7 |

  `npm run build` OK. ESLint is clean on every changed file.
- **Browser runs** (the built site with a mocked server, `tools/harness/guides/e2e29.py`):
  - Every new guide was played step by step, from the Guides page and from the page itself through the NavBar's Guides button. Examples: *Print a main examination's reports* started on `/main-exams/12` begins at the Reports tab; *Issue course certificates* started on a course's gradebook begins at *Certificates and badges*.
  - On these mocked pages the steps that do not depend on data all found what they point at. A few steps need real data to point at something (for example a peer review waiting to be done). They show the usual "I can't see this on your screen yet" note, or point at the panel instead.
- **What the browser runs caught and fixed before release:**
  - *Give extra time, replay or close a paper*: the "online or paper" buttons only exist on paper-and-pen exams. The step now points at **Change Paper / Attach Paper / Use online assessment / Back to paper and pen**, whichever the paper has.
  - *See each class's marks*: the class step now has an example, so **Choose for me** picks a class and the later steps have marks to point at.
  - *Print a main examination's reports*: the class / subject / candidate step falls back to the Report Type field when the report needs no choice.
  - *See who submitted*: Export PDF only shows once scripts are ticked, so the step points at **Select all** first.
  - *Mark essay answers*: the feedback step now finds the feedback editor.
  - *See my marked exam paper*: marked papers leave the student's E-Assessments list once released, so the guide starts from **Results summary**, where every marked online paper is listed.
  - *Follow a learning path*: the course bar is only on the lesson page, so **My outcomes** is shown before leaving it for Learning paths.
  - *Review a classmate's work*: when nothing is waiting to be reviewed, the steps point at the Peer review page instead of saying they cannot see anything.
  - The course guides started from a course page now skip the course bar only on their own page. Before, a guide could skip the steps that lead to the course bar while the person was on a page that has no course bar.
- **User manual** rebuilt (254 pages):
  - the guides chapter has a note on guides for pages inside pages;
  - "New in this edition" has an update 29 entry;
  - the guide tables list all 133 guides.
