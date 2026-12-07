/* =========================================================================
   INTERACTIVE GUIDES, PART 3 (update 29): the pages you reach from inside another page.
   One main examination and its tabs, an e-assessment's questions, submissions and marking, the
   teacher's department view, course certificates and outcome mastery, a learner's marked paper,
   learning paths, peer review and offline lessons, and the admin's own account page.

   Same step format as guides.js (see the header there). These pages are not in the menu, so every
   guide opens a menu page first and then presses the link that leads in. That link step says which
   page it opens:
     open: "/main-exams/:id"          ":x" = any one part of the address, "*" = the rest
   When a guide is started on that page itself (the NavBar's Guides button -> "For this page"), the
   player skips the steps that would only bring the person to where they already are.
   pages: [...] lists other pages a guide is about, so it is offered under "For this page" there too.
========================================================================= */

/* ------------------------------------------------------------------ shared steps */
const openExam = {
  to: [{ css: ".dc-card-link" }], act: "click", safe: true, open: "/main-exams/:id",
  title: "Open the examination", body: "Press the examination's name to open its page.",
};
const examTab = (tab, body) => ({ to: { tab }, act: "click", safe: true, title: tab, body });

/* a link in the student's "Course sections" bar (same as guidesMore.js) */
const sub = (k, label) => [{ css: `.lms-subnav-link[href$="/${k}"]` }, { button: label, within: "main" }];
const openCourse = {
  to: { button: "Open", within: "main" }, act: "click", safe: true, open: "/student/courses/:id/learn",
  title: "Open the course", body: "Press Open on the course. The bar at the top of the course takes you to each part of it.",
};

/* writing questions: the same page for the admin and the teacher */
const questionSteps = [
  { to: { button: "Multiple choice" }, act: "click", safe: true, title: "Kind of question",
    body: "Press Multiple choice, or Essay or written for an answer the student types and a teacher marks." },
  { to: { field: "Question text" }, act: "type", example: "What is 15% of 200?", title: "The question", body: "Type the question." },
  { to: { field: "Marks" }, act: "type", example: "2", title: "Marks", body: "Type the marks for this question. A time limit for the question is optional." },
  { to: [{ field: "Option A" }, { field: "Marking guide" }], act: "type", example: "30", title: "Options or marking guide",
    body: "For multiple choice, fill in the four options and press Correct next to the right one. For an essay, describe what a full-marks answer contains." },
  { to: [{ button: "Add image" }], act: "look", title: "Pictures", body: "Add image puts a diagram, map or photo with the question." },
  { to: { button: ["Add question", "Save changes"] }, act: "click", final: true, title: "Add the question",
    body: "Press Add question. It goes into the Question bank, where you can edit or delete it." },
  { to: [{ heading: "Import from a Word document" }], act: "look", title: "Or import from Word",
    body: "Download the Template, type the questions in Word (Q1:, A) to D) and Answer: A), then press Choose .docx and Read document. Check every question before you import them." },
  { to: [{ heading: "Question bank" }], act: "look", title: "Question bank",
    body: "Every question with the total marks. Students see them only when the assessment opens." },
];

export const DEEP_GUIDES = [
  /* ================================================================ ADMIN · one main examination */
  { id: "main-exam-subjects", portal: "admin", cat: "Exams & results", icon: "BookOpen", route: "/main-exams",
    title: "Add subjects and papers to a main examination", summary: "Each subject or paper with its date, time, room and paper, ready to schedule.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Subjects", "Open the Subjects tab. Every subject or paper of the examination is listed here."),
      { to: { button: "Add Subject / Learning Area" }, act: "click", safe: true, title: "Add a subject", body: "Press Add Subject / Learning Area." },
      { to: { field: "Subject / Learning Area" }, act: "choose", example: "Mathematics", title: "Subject", body: "Choose the subject or learning area." },
      { to: { field: "Add it as" }, act: "look", title: "Draft, scheduled or done",
        body: "Leave it as a draft while you set it up. Scheduled opens and closes the paper by itself at its times. Done records a paper that was already sat." },
      { to: [{ field: "Date" }], act: "type", example: "today+14", title: "Date and time",
        body: "Pick the date, then the start and end time (East Africa Time). The duration is worked out for you." },
      { to: [{ field: "Question Paper / Assessment" }, { field: "Last day for marks" }], act: "look", title: "Paper or marks",
        body: "For an online examination, attach the e-assessment students will write. For paper and pen, set the last day teachers may enter marks." },
      { to: { field: "Venue / Room" }, act: "type", example: "Hall A", title: "Room", body: "Type where it is written. Candidates see it on their timetable." },
      { to: { button: "Add Subject" }, act: "click", final: true, title: "Add",
        body: "Press Add Subject, then add the next one the same way. Each row has Edit, Schedule and Remove." },
    ] },

  { id: "main-exam-paper-day", portal: "admin", cat: "Exams & results", icon: "CalendarClock", route: "/main-exams",
    title: "Give extra time, replay or close a paper", summary: "On the day: add minutes for everyone, let some students sit again, or mark a paper done.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Subjects", "Open the Subjects tab. The buttons on each paper change with its state."),
      { to: [{ button: "Schedule" }], act: "look", title: "Schedule",
        body: "Schedule makes a draft paper open and close by itself at its set times. It needs a date, a start and end time and, online, an approved paper." },
      { to: [{ button: "Add time" }], act: "look", title: "Extra time",
        body: "Add time gives everyone sitting the paper extra minutes, for example after a power cut. Type 1 to 240 minutes." },
      { to: [{ button: "Replay paper" }], act: "look", title: "Replay a paper",
        body: "Replay paper lets the students you choose sit a finished online paper again, for example those who were sick on the day." },
      { to: [{ button: ["Change Paper", "Attach Paper", "Use online assessment", "Back to paper and pen"] }], act: "look", title: "Change the paper",
        body: "Change Paper attaches a different e-assessment. In a paper-and-pen examination, Use online assessment moves one paper online and Back to paper and pen returns it." },
      { to: [{ button: "Mark done" }], act: "look", title: "Mark done",
        body: "Mark done closes a paper that was already sat, or one that will not run." },
    ] },

  { id: "main-exam-timetable", portal: "admin", cat: "Exams & results", icon: "Table2", route: "/main-exams",
    title: "Publish a main examination's timetable", summary: "Check the timetable made from the subjects, print it and publish it to students and staff.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Timetable", "Open the Timetable tab. It is made from the subjects' dates and times, so nothing is typed twice."),
      { to: { button: "Calendar" }, act: "click", safe: true, title: "List or calendar",
        body: "Press Calendar to see the papers on a calendar, or List to see them day by day." },
      { to: [{ button: "Timetable PDF" }], act: "look", title: "Print", body: "Timetable PDF prints the official timetable, one day after another." },
      { to: [{ button: ["Generate Exam Code", "Regenerate"] }, { text: "Exam code (for the local exam server)", hint: true }], act: "look", title: "Exam code",
        body: "If online papers are written on the school's local exam server, generate the exam code here and type it into the server." },
      { to: [{ button: ["Publish Timetable", "Revert to Draft"] }], act: "click", final: true, title: "Publish",
        body: "Press Publish Timetable. Students and staff then see it. Revert to Draft hides it again while you make changes." },
    ] },

  { id: "main-exam-candidates", portal: "admin", cat: "Exams & results", icon: "Users", route: "/main-exams",
    title: "Check a main examination's candidates", summary: "Who is registered, who has every subject and who still has subjects missing.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Candidates", "Open the Candidates tab."),
      { to: [{ text: "Registered Candidates" }, { heading: "Candidates", hint: true }], act: "look", title: "The counts",
        body: "How many candidates are registered, how many have every subject complete and how many still have subjects missing." },
      { to: { field: "Search by name or admission number" }, act: "type", example: "Achieng", title: "Find a candidate", body: "Type a name or admission number." },
      { to: [{ css: ".dc-route table" }, { heading: "Candidates", hint: true }], act: "look", title: "One candidate",
        body: "Press a candidate to see every subject they registered for and which ones are still incomplete." },
    ] },

  { id: "main-exam-results", portal: "admin", cat: "Exams & results", icon: "ListChecks", route: "/main-exams",
    title: "See each class's marks in a main examination", summary: "Pick a class: every candidate's mark in each subject, the total and the average.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Results", "Open the Results tab."),
      { to: [{ field: "Class" }, { css: ".dc-route select" }], act: "choose", example: "Form 3 East", title: "Class", body: "Choose a class." },
      { to: { field: "Filter by name or admission no" }, act: "type", example: "Achieng", title: "Find a candidate", body: "Type a name or admission number to narrow the list." },
      { to: [{ css: ".dc-route table" }, { heading: "Results", hint: true }], act: "look", title: "The marks",
        body: "Each candidate's percentage in every subject, then the total and the average. A dash means there is no mark yet." },
      { to: { tab: "Analytics" }, act: "look", title: "Charts and print-outs",
        body: "For charts, rankings and who needs support open Analytics. For printable lists open Reports." },
    ] },

  { id: "main-exam-reports", portal: "admin", cat: "Exams & results", icon: "FileText", route: "/main-exams",
    title: "Print a main examination's reports", summary: "Pick a report, view it, download it as PDF or Excel, and set the subject codes.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Reports", "Open the Reports tab."),
      { to: { field: "Report Type" }, act: "choose", example: "Grade Distribution", title: "Report",
        body: "Choose the report: summary, merit lists, class results, subject analysis, grade distribution, nominal roll, missing marks, result slips and more." },
      { to: [{ field: "Class" }, { field: "Subject" }, { field: "Search by name or admission no" }, { field: "Report Type", hint: true }], act: "look", title: "Class, subject or candidate",
        body: "Some reports are for one class, one subject or one candidate. Choose it here when asked." },
      { to: { button: "View" }, act: "click", safe: true, title: "View", body: "Press View to see the report on the screen." },
      { to: [{ button: "PDF" }, { button: "Excel" }], act: "click", final: true, title: "Download",
        body: "Press PDF or Excel to download it. The same reports are also in the Report Centre." },
      { to: [{ button: "Subject codes & key" }], act: "click", safe: true, title: "Subject codes",
        body: "Subject codes & key sets the short code and wording on every report's columns and key. Reports list subjects from the smallest code." },
    ] },

  { id: "main-exam-settings", portal: "admin", cat: "Exams & results", icon: "Settings", route: "/main-exams",
    title: "Edit, archive or delete a main examination", summary: "Change its name, term and dates, archive it when finished, and see every change made.",
    steps: [
      { go: "/main-exams" },
      openExam,
      examTab("Settings", "Open the Settings tab."),
      { to: { field: "Examination Name" }, act: "look", title: "Details",
        body: "Change the name, academic year, term, dates, programme, department or how students write it." },
      { to: { button: "Save Changes" }, act: "click", final: true, title: "Save", body: "Press Save Changes." },
      { to: [{ button: "Archive Examination" }, { text: "Danger Zone", hint: true }], act: "look", title: "Archive or delete",
        body: "Archive hides a finished examination and keeps its results. Delete removes it for good and can't be undone." },
      examTab("Audit log", "The Audit log lists every change made to this examination: what changed, who did it and when."),
    ] },

  /* ================================================================ ADMIN · e-assessment questions */
  { id: "e-assessment-questions", portal: "admin", cat: "Exams & results", icon: "PenSquare", route: "/e-assessments",
    title: "Add questions to an online exam", summary: "Type multiple-choice and essay questions, or import them from a Word document.",
    pages: ["/admin-e-assessments/:id/questions"],
    steps: [
      { go: "/e-assessments" },
      { to: { tab: "Assessments" }, act: "click", safe: true, title: "Assessments", body: "Open the Assessments tab." },
      { to: [{ button: "Add / manage questions" }], act: "click", safe: true, open: "/admin-e-assessments/:id/questions", title: "Questions",
        body: "Each assessment card has small buttons. Press the questions button on the assessment you want." },
      ...questionSteps,
    ] },

  /* ================================================================ ADMIN · my account */
  { id: "admin-passkey", portal: "admin", cat: "My account", icon: "Fingerprint", route: "/dashboard",
    title: "Sign in with fingerprint or face", summary: "Set up this phone or computer to sign in without typing your password.",
    steps: [
      { go: "/dashboard" },
      { to: [{ css: ".dc-sidebar .dc-user" }], act: "click", safe: true, open: "/profile", title: "Your account",
        body: "Press your name at the bottom of the menu. On a phone, open the menu first." },
      { to: [{ heading: "Fingerprint / face sign-in" }], act: "look", title: "Fingerprint / face sign-in",
        body: "The devices that can sign in to your account without a password are listed here." },
      { to: [{ button: "Turn on for this device" }, { heading: "Fingerprint / face sign-in", hint: true }], act: "click", final: true, title: "Turn it on",
        body: "Press Turn on for this device and follow your phone or computer. Remove a device you no longer use." },
    ] },

  /* ================================================================ TEACHER · e-assessments */
  { id: "t-e-assessment-questions", portal: "teacher", cat: "Exams", icon: "PenSquare", route: "/teacher/e-assessments",
    title: "Add questions to my online exam", summary: "Type multiple-choice and essay questions, or import them from a Word document.",
    steps: [
      { go: "/teacher/e-assessments" },
      { to: { button: "Questions", within: "main" }, act: "click", safe: true, open: "/teacher/e-assessments/:id/questions", title: "Questions",
        body: "Press Questions on the e-assessment." },
      ...questionSteps,
    ] },

  { id: "t-e-assessment-submissions", portal: "teacher", cat: "Exams", icon: "FolderDown", route: "/teacher/e-assessments",
    title: "See who submitted and ask for a remark", summary: "Every script with its score, the camera photos and a remark request.",
    steps: [
      { go: "/teacher/e-assessments" },
      { to: { button: "Submissions", within: "main" }, act: "click", safe: true, open: "/teacher/e-assessments/:id/submissions", title: "Submissions",
        body: "Press Submissions on the e-assessment." },
      { to: { field: "Search student" }, act: "type", example: "Achieng", title: "Find a student", body: "Type a student's name." },
      { to: { field: "Filter by status" }, act: "look", title: "Status", body: "Show only pending, marked or locked scripts, or those waiting for a remark." },
      { to: [{ button: "View camera photos" }], act: "look", title: "Camera photos",
        body: "If the exam used the camera, see the photos taken while the student wrote it." },
      { to: [{ button: "Request remark" }], act: "look", title: "Remark",
        body: "Marked scripts lock by themselves. If a score must change, press Request remark and give the reason. You can mark it again once the admin approves." },
      { to: [{ button: "Export PDF" }, { css: "[aria-label='Select all']" }], act: "look", title: "Print scripts",
        body: "Tick the scripts you want (or Select all), then press Export PDF. Download PDF on a row prints one script." },
    ] },

  { id: "t-mark-essays", portal: "teacher", cat: "Exams", icon: "PenLine", route: "/teacher/e-assessments",
    title: "Mark essay answers", summary: "Go through the answers one by one, give a score and feedback, and follow your progress.",
    pages: ["/teacher/e-assessments/marking/:id"],
    steps: [
      { go: "/teacher/e-assessments" },
      { to: { button: "Mark submissions", within: "main" }, act: "click", safe: true, open: "/teacher/e-assessments/:id/all-questions-marking", title: "Mark submissions",
        body: "Press Mark submissions on the e-assessment. Marking needs a computer or tablet, not a phone." },
      { to: { tab: "Live marking" }, act: "click", safe: true, title: "Live marking", body: "Open Live marking. The number shows how many answers are waiting." },
      { to: [{ css: "[aria-label='Answer queue']" }], act: "look", title: "The queue", body: "Each dot is an answer. Press one to jump to it." },
      { to: [{ text: "Student's answer", hint: true }], act: "look", title: "Read the answer",
        body: "The student's answer is next to the marking scheme. Highlight the points that earn marks." },
      { to: [{ field: "Score for this answer" }, { css: "[aria-label='Quick marks']" }], act: "look", title: "Score",
        body: "Type the score or press a quick mark. Zero and Repetition give no mark and move on." },
      { to: [{ css: "[aria-label='Feedback for the student']" }], act: "look", title: "Feedback", body: "Write a short comment for the student if you wish." },
      { to: [{ button: "Mark and next" }], act: "click", final: true, title: "Mark and next", body: "Press Mark and next (or Enter) to save the mark and open the next answer." },
      { to: { tab: "Progress" }, act: "click", safe: true, title: "Progress", body: "Progress shows how many answers each student still has to be marked." },
      { to: { tab: "Flags" }, act: "look", title: "Flags", body: "Answers you flagged for a second look are listed under Flags. Review shows everything you have marked." },
    ] },

  /* ================================================================ TEACHER · courses */
  { id: "t-department-view", portal: "teacher", cat: "Courses (LMS)", icon: "Building2", route: "/teacher/courses",
    title: "Watch my department's courses", summary: "For heads of department: every course, staff activity, marking waiting and grade summaries.",
    steps: [
      { go: "/teacher/courses" },
      { to: { button: "Department view" }, act: "click", safe: true, open: "/teacher/department", title: "Department view",
        body: "Press Department view. It shows only for teachers allowed to see department dashboards." },
      { to: { tab: "Courses" }, act: "look", title: "Courses",
        body: "Every course with its learners, staff, lessons, assignments and quizzes. A course that needs attention shows a flag with the reason." },
      { to: { tab: "Staff activity" }, act: "click", safe: true, title: "Staff activity",
        body: "How many lessons each teacher published, assignments graded and announcements posted lately." },
      { to: { tab: "Moderation" }, act: "click", safe: true, title: "Moderation", body: "Assignments with work waiting to be marked, oldest first, and assignments without a rubric." },
      { to: { tab: "Grade summaries" }, act: "click", safe: true, title: "Grade summaries",
        body: "Mean, median and pass rate of each course, to spot a course where many learners are struggling." },
    ] },

  { id: "t-lms-certificates", portal: "teacher", cat: "Courses (LMS)", icon: "Award", route: "/teacher/courses",
    title: "Issue course certificates and badges", summary: "Completion certificates for learners who passed, and badges for what they achieved.",
    pages: ["/teacher/courses/:id/gradebook"],
    steps: [
      { go: "/teacher/courses" },
      { to: [{ css: '.lms-chip-link[href$="/gradebook"]' }, { button: "Gradebook", within: "main" }], act: "click", safe: true, open: "/teacher/courses/:id/gradebook",
        title: "Open Gradebook", body: "Press Gradebook on the course card." },
      { to: { button: "Certificates and badges" }, act: "click", safe: true, open: "/teacher/courses/:id/certificates", title: "Certificates and badges",
        body: "Press Certificates and badges." },
      { to: { button: "Check who qualifies" }, act: "click", safe: true, title: "Check first",
        body: "Press Check who qualifies to see how many learners would get a certificate, without issuing anything." },
      { to: { button: "Issue certificates" }, act: "click", final: true, title: "Issue",
        body: "Press Issue certificates. Each certificate has a code anyone can check. Revoke one if it was issued by mistake." },
      { to: { field: "Badge name" }, act: "type", example: "Star reader", title: "A badge", body: "Type a badge name, then choose the rule for earning it." },
      { to: [{ button: "Create badge" }], act: "click", final: true, title: "Create badge",
        body: "Press Create badge. Check all badges and Award all badges give it to every learner who has earned it." },
    ] },

  { id: "t-lms-outcomes", portal: "teacher", cat: "Courses (LMS)", icon: "Target", route: "/teacher/courses",
    title: "See outcome mastery for a course", summary: "How far learners have mastered each outcome, from their marked work and quizzes.",
    steps: [
      { go: "/teacher/courses" },
      { to: [{ css: '.lms-chip-link[href$="/outcomes"]' }, { button: "Outcome mastery", within: "main" }], act: "click", safe: true, open: "/teacher/courses/:id/outcomes",
        title: "Open Outcome mastery", body: "Press Outcome mastery in the Insight row of the course card." },
      { to: [{ css: "[aria-label='Outcome summary']" }, { heading: "Outcome mastery", hint: true }], act: "look", title: "Each outcome",
        body: "Each outcome with how many learners have evidence for it and how well they are doing." },
      { to: { field: "Type a name" }, act: "type", example: "Achieng", title: "One learner", body: "Type a learner's name to see their outcomes one by one." },
    ] },

  /* ================================================================ STUDENT */
  { id: "s-marked-paper", portal: "student", cat: "Results", icon: "ClipboardList", route: "/student/results",
    title: "See my marked exam paper", summary: "Your answer to every question, the marks, your teacher's remarks and the model answer.",
    steps: [
      { go: "/student/results" },
      { to: [{ css: "button.sr-row" }, { heading: "Assessments", hint: true }], act: "click", safe: true, open: "/student/e-assessments/:id/result", title: "Open a paper",
        body: "Under Assessments, press an online paper once its marks are released. A paper written on paper shows the mark only." },
      { to: [{ text: "Your answer" }, { text: "Answer script", hint: true }], act: "look", title: "Your answers", body: "Each question with your answer and the marks you got." },
      { to: [{ text: "Teacher's remarks" }, { text: "Answer script", hint: true }], act: "look", title: "Remarks", body: "What your teacher wrote about your answer." },
      { to: [{ text: "Model answer" }, { text: "Marking points" }, { text: "Answer script", hint: true }], act: "look", title: "Model answer",
        body: "What a full-marks answer contains, to learn from your mistakes." },
    ] },

  { id: "s-paths-outcomes", portal: "student", cat: "Learning (LMS)", icon: "Route", route: "/student/courses",
    title: "Follow a learning path and see my outcomes", summary: "The lessons in the order your teacher set, and how well you are doing in each outcome.",
    pages: ["/student/courses/:id/paths", "/student/courses/:id/outcomes"],
    steps: [
      { go: "/student/courses" },
      openCourse,
      { to: sub("outcomes", "My outcomes"), act: "look", title: "My outcomes",
        body: "My outcomes in the course bar shows what your marked work and graded quizzes say about each outcome so far." },
      { to: sub("paths", "Learning paths"), act: "click", safe: true, title: "Learning paths", body: "Press Learning paths in the course bar." },
      { to: [{ button: "Continue this path" }, { heading: "My learning paths", hint: true }], act: "click", safe: true, title: "Continue",
        body: "Press Continue this path to open your next lesson. Locked lessons open when you finish the ones before them." },
    ] },

  { id: "s-peer-review", portal: "student", cat: "Learning (LMS)", icon: "MessageSquare", route: "/student/courses",
    title: "Review a classmate's work", summary: "Give feedback on the work you are given, and read the feedback on yours.",
    pages: ["/student/courses/:id/peer-review"],
    steps: [
      { go: "/student/courses" },
      openCourse,
      { to: sub("peer-review", "Peer review"), act: "click", safe: true, open: "/student/courses/:id/peer-review", title: "Peer review", body: "Press Peer review in the course bar." },
      { to: [{ button: "Start", within: "main" }, { css: "[aria-label='Reviews to do']", hint: true }, { heading: "Peer review", hint: true }], act: "click", safe: true,
        title: "Start a review", body: "Press Start on a review you have to do. When there is none, the page says so." },
      { to: [{ css: "[aria-label='Review form']" }, { heading: "Peer review", hint: true }], act: "look", title: "Your feedback",
        body: "Read the work, then answer each question of the review form." },
      { to: [{ button: ["Submit review", "Save changes"] }, { heading: "Peer review", hint: true }], act: "click", final: true, title: "Submit",
        body: "Press Submit review. You can change it until the round closes." },
      { to: [{ css: "[aria-label='Feedback received']" }, { heading: "Peer review", hint: true }], act: "look", title: "Feedback on your work",
        body: "Feedback on your own work appears after the round closes." },
    ] },

  { id: "s-offline-lessons", portal: "student", cat: "Learning (LMS)", icon: "WifiOff", route: "/student/courses",
    title: "Keep lessons for when I am offline", summary: "Download a course's lessons to this device and study them without internet.",
    pages: ["/student/courses/:id/offline"],
    steps: [
      { go: "/student/courses" },
      openCourse,
      { to: sub("offline", "Offline lessons"), act: "click", safe: true, open: "/student/courses/:id/offline", title: "Offline lessons",
        body: "Press Offline lessons in the course bar. It shows when your teacher has published lessons for offline use." },
      { to: [{ button: ["Download", "Update"] }, { heading: "Offline lessons", hint: true }], act: "click", final: true, title: "Download",
        body: "Press Download while you have internet. Update gets a newer copy when your teacher changes the lessons." },
      { to: [{ button: "Remove from this device" }, { heading: "Offline lessons", hint: true }], act: "look", title: "Free up space",
        body: "Remove from this device deletes the copy when you no longer need it." },
    ] },
];

/* other pages the earlier guides are about (for "For this page") */
export const MORE_PAGES = {
  "new-e-assessment": ["/admin-e-assessments"],
  "exam-mode": ["/admin-e-assessments"],
  "lms-department": ["/lms/department"],
  "lms-guardian-links": ["/lms/guardian"],
  "student-tour": ["/student/dashboard"],
  "t-lms-quiz": ["/teacher/courses/:id/quizzes", "/teacher/courses/:id/quizzes/:quiz/attempts", "/teacher/courses/:id/quizzes/:quiz/results"],
  "t-lms-discussions": ["/teacher/courses/:id/groups", "/teacher/courses/:id/peer-review"],
  "t-lms-reports": ["/teacher/courses/:id/attention", "/teacher/courses/:id/help"],
  "s-lessons": ["/student/courses/:id/learn"],
  "s-assignment": ["/student/courses/:id/assignments", "/student/courses/:id/assignments/:assignment"],
  "s-quiz": ["/student/courses/:id/quizzes", "/student/courses/:id/quizzes/:quiz"],
  "s-help-discussions": ["/student/courses/:id/help", "/student/courses/:id/discussions"],
};
