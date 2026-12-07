# Doravo Core — Update 26

Includes everything in updates 16–25. Copy the `backend/` and `frontend/` folders over your project, keeping the folder structure. Then redeploy **both the backend and the frontend**: the new analysis and the new reports come from the backend.

**Database:** nothing to run. **New packages:** none (the report pack uses `jszip`, which the backend already has).

This update rebuilds the **Analytics tab of a main examination** (Main examinations › the exam › Analytics) and adds **six analysis reports**, available in the Analytics tab, the Reports tab and the **Report Centre**.

## The new Analytics tab

The whole tab comes from one new calculation (`backend/utils/examInsights.js`). Every PDF and Excel offered in the tab uses the same calculation, so the screen and the downloads always agree. Figures follow the school rule: whole percentages, rounded down, and the pass mark from the Grading System.

At the top there are two choices, and the whole page follows them:
- **Look at:** all classes, or one class (the classes that actually sat).
- **Compare with:** an earlier examination. Every headline figure, subject and class then shows an arrow for the change, and a **Progress** section appears.

A section bar (it stays in view while you scroll, and the current section is highlighted) jumps between the sections:

| Section | What is on it |
|---|---|
| **Overview** | Ten headline figures with rings and change arrows: candidates, mean with grade, median and middle half, pass rate, highest (with name), lowest and range, spread (SD), 75% and above, papers sat (absent and pending), and how many need support. **Key findings** written in plain sentences from the figures. A ring chart of the overall results. |
| **Distribution** | Candidates in each 10-point band, coloured against the pass mark, with a line for the share at or above each band. The grade distribution from the Grading System. The bands in a table with cumulative percentages. |
| **Subjects** | Subjects ranked by mean, with the pass-mark line (and the earlier examination when comparing). A subject profile chart (radar). A box chart of the spread of marks in each subject: middle half, median, mean, lowest and highest. The subject table (rank, code, sat, absent, mean, grade, median, highest, lowest, SD, **pass rate**, 75%+, change, best and weakest class, gender gap). A **heat map** of each subject's mean in each class. The top five in every subject. Press a subject for its marks and question analysis, as before. |
| **Classes** | Class means and pass rates, and the results in each class (stacked bars). A card per class, in rank order, with a ring, results bar, top candidate, best and weakest subject, girls and boys, 75%+ and who needs support. **Analyse this class** looks at that class alone; **Mark sheet** opens its results. |
| **Boys and girls** | Mean, median, pass rate, highest and results for each. Subject means side by side, and the gap in each subject (right = girls ahead, left = boys ahead). |
| **Candidates** | The top three on a podium and the rest of the top ten. The candidates who **need support**, with the reason. **Every candidate** with a coloured mark in each subject (AB shown in red): search, filter by class, result or need (needs support, missed a paper, not yet scored, improved, dropped), sort any column, and export to PDF or CSV with the letterhead. Press a name for the full profile. |
| **Progress** (with *Compare with*) | Improved, dropped and unchanged, the average change, results that moved up or down, a chart of now against before (one dot per candidate), the size of the changes, the most improved and the biggest drops. |
| **Downloads** | Every report as **PDF** or **Excel**, for the class and comparison you chose. **Report pack**: tick several reports and download them in **one ZIP** (PDF, Excel or both). Each PDF in the pack gets its own verification code. |

**Needs support** means an average more than 10 points below the pass mark (never above 40%), or below the pass mark in at least half of the subjects sat (at least three). Absent papers count as 0 in the average, as in every report, but are left out of the subject statistics.

The sub-views at the top of the tab are now **Analysis**, **Candidate profiles** and **Class mark sheets**, and the one you are on is highlighted.

**Fixed along the way:** the grade chart was always empty (it read a field the old endpoint never filled), and the subject *Pass rate* column always said *Unavailable*. Both now show real figures.

## Six new analysis reports (PDF and Excel)

Each can be for all classes or one class (`?class=`), and those marked ✓ can include an earlier examination (`?compare=`).

| Report | Key | Compare | What is in it |
|---|---|---|---|
| Examination analysis (board report) | `analysis` | ✓ | Key findings, headline figures, score distribution chart, overall results, subjects ranked (chart and table), subject means in each class, classes ranked, boys and girls, top candidates with a podium, who needs support, progress. |
| Class analysis | `class-analysis` | ✓ | Every class compared (chart and table), then one page per class: figures, score bands, each subject against the whole examination, top ten and who needs support. |
| Top candidates per subject | `subject-top` |  | The five highest marks in every subject, ties included, with class and grade. |
| Candidates needing support | `needs-support` | ✓ | Who meets the support rule, why, their weakest subjects and (with a comparison) their change. |
| Score distribution | `score-distribution` |  | Bands with cumulative percentages, quartiles, grades in each subject, and each class by band. |
| Individual candidate analysis | `individual-analysis` | ✓ | One page per candidate: a chart of their marks against the pass mark, each subject against the class and examination mean, their position in each subject, progress and a written comment. Up to 400 pages per file: choose a class for bigger examinations. |

Every PDF is registered in **Issued documents** with a verification code and QR code, like the other examination reports. Subjects are listed by code, smallest first. Where the school does not show positions (Settings › Institution type), positions and the podium are left out of the reports **and of the Analytics tab**; the top list is then called *Highest averages*. TTC is unchanged.

**Where they are:**
- Analytics tab › Downloads (with the class and comparison chosen on the page).
- Reports tab of the examination (on-screen preview, then Excel or PDF).
- **Report Centre › Main examination reports**: the six reports are at the top of the list, with a **Class** choice (*All classes* or a class that sat) and an optional **Compare with**.

## New endpoints (backend)

| Endpoint | What it returns |
|---|---|
| `GET /api/main-exams/:id/analytics/insights?class=&classId=&compare=` | Everything the Analytics tab shows (JSON). `?only=classes` returns just the classes that sat, with counts (used by the Report Centre). |
| `GET /api/main-exams/:id/reports/{analysis, class-analysis, subject-top, needs-support, score-distribution, individual-analysis}` | The report as JSON, plus `/excel` and `/pdf`. |
| `GET /api/main-exams/:id/reports/pack?keys=a,b,c&format=pdf\|excel\|both&class=&compare=` | Several reports in one ZIP, with a READ-ME listing the files and anything left out (for example a comparison report with no earlier examination). Up to 16 reports. The response headers `X-Pack-Files` and `X-Pack-Skipped` give the counts. |

All are behind the same sign-in and the *E-Assessments* page permission as the other main examination routes.

## Guide and manual

- New interactive guide **Read the examination analysis** (Exams & results).
- User Manual: new section **10.3 The Analytics tab**, covering the sections, the support rule and the six analysis reports, with screenshots of the tab and the PDFs. The Report Centre rows were updated too. 246 pages.

## Files changed

**Backend**
- `backend/utils/examInsights.js` (new): the calculation.
- `backend/utils/insightShapes.js` (new): the six PDF and Excel reports.
- `backend/controllers/mainExamReports.controller.js`: section 14, the insights handlers (class scope, comparison, institution positions).
- `backend/controllers/mainExamExports.controller.js`: the six reports registered; shared `produceExport`; the report pack.
- `backend/routes/mainExams.js`: the new routes.
- `backend/utils/profileWording.js`: no podium where positions are off.
- `backend/server.js`: exposes the `X-Pack-Files` / `X-Pack-Skipped` headers (CORS).
- `backend/tests/u26ExamInsights.test.js` (new, 15 tests) and `backend/tests/run-all.js`.

**Frontend**
- `frontend/src/components/mainExams/ExamInsights.jsx` (new): the Analytics tab.
- `frontend/src/pages/MainExaminationDashboard.jsx`: the tab uses it; highlighted sub-views; the six reports in the Reports tab with a preview.
- `frontend/src/pages/ReportCentre.jsx`: the six reports, the class choice and the optional comparison.
- `frontend/src/guides/guides.js`: the new guide.

## Checks run

- Backend: **1814 of 1814** tests pass (15 new), including figures checked by hand, the class scope, the comparison, the support rule, positions hidden, and every new report rendered to PDF and Excel with data, for one class, with a comparison, and empty.
- Frontend: `npm run build` (with `check:ui`) passes. Guides 14/14, results analytics 7/7, offline 14/14, cache 25/25, timetable PDF 16/16.
- The tab was checked in a browser in light and dark mode, on a computer and a phone, with a comparison and with one class, including a PDF downloaded from the tab.
