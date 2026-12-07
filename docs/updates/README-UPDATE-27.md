# Doravo Core — Update 27

Includes everything in updates 16–26. Copy the `backend/` and `frontend/` folders over your project, keeping the folder structure. Then redeploy **both the backend and the frontend**.

**Database:** nothing to run by hand. The four new tables are created on start-up (`ensureSchema`). The same SQL is in `backend/migrations/2026-12-06_prof_docs.sql` if you prefer to run it yourself.
**New packages:** none. Word files are built with `jszip`; `mammoth` (used by the tests) and `xlsx` are already in `backend/package.json`.
**New data:** `backend/data/curriculum/` (116 files, 5 MB). It holds the built-in KICD curriculum library. Deploy it with the backend.

This update has two parts:
1. A sweep of the whole app for school-type compatibility, with every problem found fixed.
2. A new **Professional Documents** module: schemes of work, lesson plans and records of work covered, for all ten school types.

---

## 1. Professional Documents (new module, Core)

**Where:**
- **Teachers:** *Professional Documents* in the teacher menu.
- **Office:** *Academics › Professional documents*, open to admins and to sub-admins with the new page **Professional Documents**.
- **Not included:** no licence or module switch. It is part of Core.

### Each school type gets its own documents and wording

| School type | Documents | Format |
|---|---|---|
| Primary, Junior, Senior (CBE) | Scheme of Work · Lesson Plan · Record of Work Covered | KICD competency-based. The scheme has Week, Lesson, Strand, Sub strand, Specific learning outcomes, Key inquiry questions, Learning experiences, Resources, Assessment and Reflection. The lesson plan has Introduction, Development and Conclusion, plus core competencies, values, PCIs and links to other areas. Lessons are 30, 35 or 40 minutes by level. |
| Teacher training colleges | the same | KICD Diploma in Teacher Education, 60-minute lessons |
| TVET (CBET) | Learning Plan (Scheme of Work) · Session Plan · Record of Work | TVET CDACC. The plan has Session, Learning outcome, Trainer and trainee activities, Resources and references, Learning checks and Reflections. The session plan uses the BOPPPS steps. Words used: *Unit of competency*, *Trainee*, *Trainer*. |
| Technical training institutes (KNEC) | Scheme · Lesson plan · Record | Topic / Sub-topic |
| Cambridge | Scheme of Work (Medium-term Plan) · Lesson Plan (Short-term Plan) | Unit / Topic, objective codes, Starter / Main / Plenary |
| Edexcel | Scheme · Lesson plan | Topic / Sub-topic, specification references |
| IB | Unit Planner and Weekly Overview | Key and related concepts, global context, statement of inquiry, inquiry questions (factual, conceptual, debatable), objectives and criteria, ATL skills |
| American | Unit Plan and Pacing Guide, by **semester** | Standards, essential questions, differentiation |

The page, the forms, the PDF, Word and Excel files, the submission report and the guides all use the right words for the school type.

### Built-in curriculum library and school designs

**What is built in:** 115 KICD curriculum designs, read from the published design PDFs.

| Grades | Coverage |
|---|---|
| 1–3 | The activity areas |
| 4–6 | Nine learning areas |
| 7–9 | 16 subjects |
| 10 | 22 Senior School subjects |

**What each design holds:**
- strands and sub-strands, with the KICD lesson numbers;
- specific learning outcomes and learning experiences;
- key inquiry questions;
- core competencies, values, PCIs and links to other areas.

**How a scheme fills itself:**
1. The teacher picks a teaching assignment.
2. The matching design is chosen automatically.
3. The teacher ticks the sub-strands for the term.
4. **Prepare** writes out every lesson, week by week. It skips half-term and other no-teaching weeks.
5. The capacity check lists what will not fit this term, ready for next term.

**Adding or replacing designs:** the office can add designs in **Curriculum library › Add a design**, using a simple outline:

| Mark | Means |
|---|---|
| `##` | Strand |
| `- name (lessons)` | Sub-strand |
| `*` | Outcome |
| `+` | Experience |
| `?` | Inquiry question |

- This covers subjects the library does not have: Cambridge, IB, American, TVET units, Grade 10 Kiswahili and Literature, and technical subjects.
- A school design with the same subject and grade **replaces** the KICD one for that school.

No AI drafting is used. All content comes from the designs.

### Approval workflow

- **Who creates:** only teachers. The owner can edit while the document is a **draft** or **returned**.
- **Who sees drafts:** the owner and the office only.
- **Who reviews:**
  - heads of department named in **Settings**, either for all subjects or for the subjects you list;
  - plus the office.
  - Nobody reviews their own documents.
- **Review actions:** *Return for changes* (a comment is required) or *Approve*. Every action is kept under **Comments and review**.
- **Approved PDF:** carries an **APPROVED** stamp with the date and the reviewer's title (configurable, e.g. "HoD Mathematics"). It also shows the prepared, submitted and approved names and dates, and signature lines.
- **Registration:** every PDF is registered in **Issued documents** with prefix **PD**, a QR code and a verification code.
- **Lesson plans** come from any row of a scheme, already filled. **Records of work** come from the scheme: tick each lesson as taught and add the date and work covered.
- **Submission report:** shows every teaching assignment for the term, with its scheme status, record status and lesson-plan count, plus **Not submitted** (who to follow up). It downloads as PDF or Excel, also from the **Report Centre › Teaching documents**.
- **Settings:** weeks per term (default 13/14/9; 18 for semester types) and the no-teaching weeks.

### Files

- **Backend:**
  - `routes/profDocs.js` (mounted at `/api/prof-docs`);
  - `utils/profDocFormats.js`, `profDocsGen.js`, `curriculumLibrary.js`, `profDocExport.js`;
  - `data/curriculum/`;
  - the migration;
  - `ensureSchema` hook, `server.js` mount, `docKit` type `prof-doc` → PD, page key in `utils/pages.js`.
- **Frontend:**
  - `components/profDocs/ProfDocsWorkspace.jsx` and `profDocsUtil.js`;
  - `pages/teacher/TeacherProfDocs.jsx` and `pages/profDocs/ProfessionalDocuments.jsx`;
  - routes in `App.jsx` and `lazyPages.js`;
  - teacher menu, module hub, `componentAccess`, `permissions`, Issued documents filter, Report Centre, 4 new guides.
- **Manual:** new chapter 15, *Professional documents*.

---

## 2. Sweep: are the features compatible with every school type? (found and fixed)

Every report, analysis and new document was generated under all ten school types and scanned for words that belong to another system, broken layouts and crashes.

| # | Found | Fixed |
|---|---|---|
| 1 | **Main-exam Analytics** screen: the key findings and "why this candidate needs support" always said *subject* and *student*, and TVET said *below pass*. (The downloads were already right.) | The screen now uses the school's words: *learning area*, *unit*, *course*; *learner*, *trainee*. Competence-based schools see **Not yet competent**. (`utils/profileWording.applyProfileToInsights`, called in `mainExamReports.controller`) |
| 2 | Report field **values** such as "3 sat · 1 below pass" were not reworded; only the labels were. | Values are reworded as well. |
| 3 | **Every wide PDF table** (all reports, not only the new ones): when a table was very wide, headings broke inside a word ("Reflectio-n", "W-k", "Ls-n"). | The table engine (`utils/reportExport.drawPdfTable`) keeps each column's longest word on one line and shrinks only the text that can wrap. |
| 4 | PDF tables built with `label` instead of `header` printed **blank column headings**. | All table builders in this module use `header`. The shared engine is unchanged for existing reports. |
| 5 | **Curriculum names** read from the KICD PDFs had PDF column bleed, lost first words, dangling ")" or "3)" and empty names. Examples: "to Geography", "Electrical lessons)", "● ● ●". G7 Mathematics counted 158 lessons instead of KICD's 150. G9 Mathematics had Scale Drawing filed under Algebra. G7 Integrated Science had Acids, Bases and Indicators under Scientific Investigation. | 2,713 sub-strands checked. Names were repaired from the PDF text, with curated fixes for the rest, and stray rows removed. G7 Mathematics and G7 Integrated Science are 150 lessons each, as KICD. A test now guards the library. |
| 6 | TVET Excel sheet names and the submission report said *Scheme of work* / *Lesson plan* / "Every scheme of work is in". | They use the format's names: *Learning Plan*, *Session Plan*. |

**Already correct under every type:**
- the six u26 analysis reports;
- report cards, transcripts and progress reports (covered by earlier tests);
- the timetable PDFs;
- offline mode;
- the API cache.

---

## Tests

| Suite | Result |
|---|---|
| Backend | **1830 / 1830** (16 new for this module) |
| Frontend build | passes |
| Frontend tests | guides 14/14 · UI rules · API cache 25/25 · offline pack 14/14 · offline school 19/19 · results analytics 7/7 · timetable PDF 16/16 |

**What the new backend tests cover:**
- the whole route flow;
- roles (403/404/409);
- the approval stamp;
- the Word and Excel files;
- the compliance report;
- school designs overriding KICD;
- an **every-school-type** sweep: scheme → record → lesson plan → approve → PDF, Word and Excel in the type's own words;
- wording on the analytics screen;
- the clean-names guard on the library.

The full flow (teacher creates, edits and submits; HoD approves and downloads; compliance, library, settings and phone views) was also clicked through in a browser.

## Known limits

- Grade 10 uses the **first Senior School edition (2024)**. KICD revised it in July 2025. Teachers can edit any cell, or the school can add its own copy.
- Pre-primary, DTE, TVET, Cambridge, IB and American designs are **not built in**. KICD and the awarding bodies do not publish them openly. Schools add them in the library.
- French, German and the Grade 1–3 CRE activity designs had no lesson counts in their PDFs, so the lessons are spread evenly. Adjust them in the wizard.
