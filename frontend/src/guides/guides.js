/* =========================================================================
   INTERACTIVE GUIDES — the guides themselves (update 11)

   The printed user manual, turned into step-by-step walk-throughs that run on the real screens.
   Each guide:
     id       unique, kebab-case (also used in links: /guides?play=<id>)
     portal   "admin" | "teacher" | "student"
     cat      group on the Guides page
     icon     lucide icon name (pages/Guides.jsx ICONS)
     route    the page the guide is about (the guide is listed only if the person can open it)
     steps    in order:
       { go: "/route" }   open a page from the menu (the steps are worked out from moduleHubs.js)
       { to, title, body, act, ... } point at something:
          to       target spec, or a list of specs tried in order (guides/guideEngine.js findTarget);
                   a spec with hint: true is only "look here" (no Do it for me), e.g. a panel instead of its buttons
          act      "click"  waits for the press, then moves on
                   "type"   waits for typing; `example` lets Show me type a sample
                   "choose" a drop-down; `example` = the option Show me picks
                   "look"   just explains; Next moves on
          safe     Show me may press it itself (opening a tab or a form, never saving anything)
          final    the button that saves / sends: Doravo points at it but the person presses it
          open     (update 29) a press that opens a page outside the menu, e.g. open: "/main-exams/:id"
                   (":x" = any one part of the address, "*" = the rest). Started on that page, the
                   guide skips the steps that only lead there (guideEngine.js leadSkip).
     pages    (optional, update 29) other pages the guide is about, so the NavBar's Guides button
              offers it under "For this page" there too (same patterns as open)
   Plain words, like the manual. Examples are clearly samples and nothing is ever saved for the
   person: every guide stops at the final button and leaves it to them.
   scripts/test-guides.mjs checks every guide (ids, pages, steps) on every build.
========================================================================= */

import { MORE_GUIDES } from "./guidesMore.js"; // update 14: LMS, timetabling, practicum and the other pages
import { DEEP_GUIDES, MORE_PAGES } from "./guidesDeep.js"; // update 29: pages reached from inside other pages

/* ------------------------------------------------------------------ shared tour steps */
const tour = (portal) => [
  { to: [{ css: ".dc-sidebar .dc-nav" }, { button: "Open menu" }], act: "look",
    title: "The menu",
    body: portal === "admin"
      ? "Every module is in the menu on the left. A module with several pages opens its list of pages when you press it. On a phone, press the menu button at the top to open it."
      : "Everything you can open is in the menu on the left. On a phone, press the menu button at the top to open it." },
  { to: { button: "Go back" }, within: "navbar", act: "look", title: "Back",
    body: "Back takes you to the page you were on before, like the back button of a browser." },
  { to: { button: "Go to home" }, act: "look", title: "Home",
    body: "Home brings you to your own home page from anywhere." },
  { to: { guide: "navbar-guides" }, act: "look", title: "Guides",
    body: "Press Guides at any time to see how to do something. Show me plays it for you; Guide me waits while you do each step." },
  { to: [{ button: ["Switch to dark mode", "Switch to light mode"] }], act: "look", title: "Light or dark",
    body: "This button switches between a light and a dark screen. Your choice is kept on this device." },
  { to: [{ css: ".dc-sidebar .dc-user" }], act: "look", title: "Your profile",
    body: "Your name is at the bottom of the menu. Press it to open your profile, change your password or set up fingerprint / face sign-in." },
  { to: { button: "Log out" }, act: "look", final: true, title: "Log out",
    body: "Log out when you finish, especially on a shared computer. Sign-in also ends by itself after a few minutes without use." },
];

const FIRST_GUIDES = [
  /* ================================================================ ADMIN */
  { id: "admin-tour", portal: "admin", cat: "Getting started", icon: "Compass", route: "/dashboard",
    title: "Find your way around", summary: "The menu, Back and Home, Guides, dark mode and your profile.",
    steps: [{ go: "/dashboard" }, ...tour("admin")] },

  { id: "admit-student", portal: "admin", cat: "Students", icon: "UserPlus", route: "/admissions",
    title: "Admit a new student", summary: "Fill in the admission form, choose the admission number and save.",
    steps: [
      { go: "/admissions" },
      { to: { tab: "New admission" }, act: "click", safe: true, title: "Open the form", body: "Press New admission." },
      { to: { field: "Full name" }, act: "type", example: "Jane Achieng Otieno", title: "Student's name", body: "Type the student's full name." },
      { to: { field: "Gender" }, act: "choose", example: "Female", title: "Gender", body: "Choose Male or Female." },
      { to: { field: "Class" }, act: "type", example: "Form 1 East", title: "Class", body: "Type the class exactly as your school writes it, for example Form 1 East." },
      { to: { field: "Year of study" }, act: "choose", example: "1", title: "Year of study", body: "Choose the year the student is in." },
      { to: { field: "Boarding status" }, act: "choose", example: "Day", title: "Day or boarding", body: "Choose Day scholar or Boarder. For a boarder you will also pick the hostel and room; full rooms can't be chosen." },
      { to: { field: ["Phone", "07XX XXX XXX"] }, act: "type", example: "0712 345 678", title: "Parent or guardian phone",
        body: "Type the first parent or guardian's phone. It is required, and fee SMS and school messages go to this number." },
      { to: { button: "Auto-generate" }, act: "look", title: "Admission number",
        body: "Choose Auto-generate, Type it, or Assign later. A student without a number uses the login ID as the fee payment reference until a number is given." },
      { to: { button: "Admit student" }, act: "click", final: true, title: "Save",
        body: "Check the details, then press Admit student. The login ID and temporary password are shown once: print or copy them for the student." },
    ] },

  { id: "register-account", portal: "admin", cat: "Students", icon: "IdCard", route: "/registration",
    title: "Create a teacher or staff account", summary: "Register a teacher, an admin or a sub-admin with only the pages they need.",
    steps: [
      { go: "/registration" },
      { to: { tab: "Teacher" }, act: "click", safe: true, title: "Who are you adding?", body: "Choose Student, Teacher or Admin / sub-admin. We'll add a teacher." },
      { to: { tab: "Manual entry" }, act: "click", safe: true, title: "One person", body: "Manual entry adds one person. Bulk upload adds many from a spreadsheet." },
      { to: { field: "Full name" }, act: "type", example: "Peter Ouma", title: "Name", body: "Type the teacher's full name." },
      { to: { field: "Subject" }, act: "type", example: "Mathematics", title: "Subject", body: "Type the main subject." },
      { to: { field: "Phone" }, act: "type", example: "0722 000 111", title: "Phone", body: "Type the teacher's phone number." },
      { to: { tab: "Admin / sub-admin" }, act: "look", title: "Admins and sub-admins",
        body: "For a sub-admin, tick exactly the pages the person needs on this tab. They will see nothing else, and page access is fixed once the account is created." },
      { to: { button: ["Register", "Admit student"] }, act: "click", final: true, title: "Save",
        body: "Press Register. The new account gets a temporary password that must be changed at the first sign-in." },
    ] },

  { id: "bulk-upload", portal: "admin", cat: "Students", icon: "FileSpreadsheet", route: "/registration",
    title: "Add many students from Excel", summary: "Download the template, fill one row per student, upload and check.",
    steps: [
      { go: "/registration" },
      { to: { tab: "Student" }, act: "click", safe: true, title: "Students", body: "Choose Student (or Teacher, for staff)." },
      { to: { tab: "Bulk upload" }, act: "click", safe: true, title: "Bulk upload", body: "Press Bulk upload." },
      { to: [{ heading: "Before you start" }], act: "look", title: "Before you start", body: "Read the short checklist: which columns are needed and how classes should be written." },
      { to: { button: "Upload file" }, act: "click", final: true, title: "Upload the file",
        body: "Fill one row per student in the template, then press Upload file. You will see a preview first; rows with problems are listed and skipped, and nothing is saved until you confirm." },
    ] },

  { id: "find-student", portal: "admin", cat: "Students", icon: "Search", route: "/students",
    title: "Find a student and change their record", summary: "Search, filter, choose columns and edit or deactivate.",
    steps: [
      { go: "/students" },
      { to: { field: "Search by name or admission number" }, act: "type", example: "Jane", title: "Search", body: "Type part of a name or an admission number." },
      { to: { button: "Class" }, act: "look", title: "Filters", body: "Year, Gender, Class and Status narrow the list. They only offer values that are in your records." },
      { to: { button: "Columns" }, act: "click", safe: true, title: "Columns", body: "Columns chooses which details show in the table." },
      { to: [{ css: ".dc-main table" }, { heading: "Student records" }], act: "look", title: "Edit or deactivate",
        body: "Use the buttons on a student's row to edit or deactivate. Deactivate stops sign-in but keeps every result and fee record. Tick several rows to change them together." },
      { to: { button: "Excel" }, act: "look", title: "Download", body: "Excel and Print give the list with your school letterhead." },
    ] },

  { id: "profile-changes", portal: "admin", cat: "Students", icon: "UserCheck", route: "/profile-change-requests",
    title: "Approve profile changes", summary: "Students' requested corrections wait here for you.",
    steps: [
      { go: "/profile-change-requests" },
      { to: [{ css: ".dc-main table" }, { css: ".dc-main .dc-panel" }], act: "look", title: "Waiting changes",
        body: "After their first correction, changes a student asks for (class, gender, email, phone, assessment number) wait here. Approve or reject each one; the student is told." },
    ] },

  { id: "graduation", portal: "admin", cat: "Students", icon: "GraduationCap", route: "/graduation",
    title: "Prepare a graduation", summary: "Create the ceremony, check the list, publish and complete.",
    steps: [
      { go: "/graduation" },
      { to: [{ button: ["Create ceremony", "New ceremony"] }], act: "look", title: "New ceremony",
        body: "Start a ceremony with its name, class year, date and venue. Every final-year student joins the prospective graduates automatically." },
      { to: { field: "Name" }, act: "type", example: "Graduation 2026", title: "Name", body: "Give the ceremony a name." },
      { to: { field: "Graduation year" }, act: "type", example: "2026", title: "Year", body: "Type the graduation year." },
      { to: { field: "Ceremony date" }, act: "type", example: "today+30", title: "Date", body: "Pick the ceremony date (optional)." },
      { to: [{ button: ["Create ceremony", "New ceremony"] }], act: "click", final: true, title: "Create",
        body: "Press Create ceremony. Then: Publish tentative list, Publish final list, and Complete to write the graduate records." },
    ] },

  { id: "reset-password", portal: "admin", cat: "Staff & users", icon: "KeyRound", route: "/password-reset",
    title: "Reset a forgotten password", summary: "Find the person and give them the default password.",
    steps: [
      { go: "/password-reset" },
      { to: { tab: "Students" }, act: "click", safe: true, title: "Who forgot?", body: "Choose Staff and admins, Students or Teachers." },
      { to: { field: "Name or username" }, act: "type", example: "Jane", title: "Find them", body: "Type the person's name or username." },
      { to: [{ button: "Reset password" }, { css: ".dc-main table" }], act: "click", final: true, title: "Reset",
        body: "Press Reset password on their row. The password becomes the default; they must choose a new one at the next sign-in, and their fingerprint / face sign-in is removed." },
    ] },

  { id: "manage-users", portal: "admin", cat: "Staff & users", icon: "Users", route: "/users",
    title: "See every login account", summary: "Roles, the pages each account can open, and status.",
    steps: [
      { go: "/users" },
      { to: { tab: "Admins & sub-admins" }, act: "click", safe: true, title: "Filter by role", body: "The tabs show all accounts, admins and sub-admins, teachers or students." },
      { to: { field: "Search username or email" }, act: "type", example: "admin", title: "Search", body: "Type a username or email to find an account." },
    ] },

  { id: "give-rank", portal: "admin", cat: "Staff & users", icon: "Award", route: "/ranks",
    title: "Give a rank (prefect, HOD…)", summary: "Record positions for staff and students.",
    steps: [
      { go: "/ranks" },
      { to: { tab: "Teachers" }, act: "click", safe: true, title: "Staff or students", body: "Choose Teachers or Students." },
      { to: [{ heading: "rank titles" }], act: "look", title: "Your titles", body: "Add the titles your school uses here, rename them or change their order. A title someone holds is hidden instead of deleted." },
      { to: [{ heading: "Give a rank" }, { button: "Save rank" }], act: "look", final: true, title: "Give a rank",
        body: "Pick the person and the rank, add a note if you like (for example Sciences) and press Save rank. Each person holds one rank." },
    ] },

  { id: "new-e-assessment", portal: "admin", cat: "Exams & results", icon: "MonitorCheck", route: "/e-assessments",
    title: "Create an online exam (e-assessment)", summary: "Set the title, time, marks and access code.",
    steps: [
      { go: "/e-assessments" },
      { to: { tab: "Assessments" }, act: "click", safe: true, title: "Assessments", body: "Open the Assessments tab." },
      { to: { button: "New assessment" }, act: "click", safe: true, title: "New assessment", body: "Press New assessment." },
      { to: { field: ["e.g. Endterm", "Title"] }, act: "type", example: "Endterm Mathematics", title: "Title", body: "Type the name students will see." },
      { to: { field: ["30", "Duration"] }, act: "look", title: "Time and marks", body: "Set how many minutes it lasts and the total marks." },
      { to: { field: ["e.g. MATHS2026", "Access code"] }, act: "type", example: "MATHS2026", title: "Access code", body: "Students type this code to start. Give it to them in the exam room." },
      { to: { button: "Create Assessment" }, act: "click", final: true, title: "Create",
        body: "Press Create Assessment, then add the questions. Only students of the chosen classes see it, and only when it opens." },
    ] },

  { id: "exam-mode", portal: "admin", cat: "Exams & results", icon: "ShieldCheck", route: "/e-assessments",
    title: "Switch on exam mode", summary: "During exams, students can only open the Take exam page.",
    steps: [
      { go: "/e-assessments" },
      { to: { tab: "Exam mode" }, act: "click", safe: true, title: "Exam mode", body: "Open the Exam mode tab." },
      { to: { button: ["Switch on now", "Switch off now"] }, act: "look", final: true, title: "Now",
        body: "Switch on now sends every student to the Take exam page until you switch it off. Staff are not affected." },
      { to: { field: "Starts" }, act: "type", example: "now+1h", title: "Or plan a period", body: "Pick when exam mode should start…" },
      { to: { field: "Ends" }, act: "type", example: "now+3h", title: "…and end", body: "…and when it ends. A period can last up to 14 days." },
      { to: { field: "Name" }, act: "type", example: "End of term exams", title: "Name", body: "Give the period a name (optional)." },
      { to: { button: "Add period" }, act: "click", final: true, title: "Save the period", body: "Press Add period. It switches on and off by itself." },
    ] },

  { id: "main-exam", portal: "admin", cat: "Exams & results", icon: "ClipboardList", route: "/main-exams",
    title: "Set up a main examination", summary: "Create the exam, then add papers, rooms and candidates.",
    steps: [
      { go: "/main-exams" },
      { to: { button: "New examination" }, act: "click", safe: true, title: "New examination", body: "Press New examination." },
      { to: { field: "Examination name" }, act: "type", example: "2026 Term 3 Final Examination", title: "Name", body: "Type the examination's full name." },
      { to: { field: "Academic year" }, act: "type", example: "2026", title: "Year and term", body: "Type the academic year, then the term or semester." },
      { to: { field: "Start date" }, act: "type", example: "today+14", title: "Dates", body: "Pick the start and end dates." },
      { to: { button: "Online" }, act: "look", title: "How it is written", body: "Choose Online or Paper and pen." },
      { to: { button: "Create examination" }, act: "click", final: true, title: "Create",
        body: "Press Create examination. Then add the papers, timetable, rooms and invigilators from the examination's page." },
    ] },

  { id: "main-exam-analytics", portal: "admin", cat: "Exams & results", icon: "BarChart3", route: "/main-exams",
    title: "Read the examination analysis", summary: "Charts, rankings, who needs support and every analysis report for one main examination.",
    steps: [
      { go: "/main-exams" },
      { to: [{ css: ".dc-card-link" }], act: "click", safe: true, open: "/main-exams/:id", title: "Open an examination", body: "Press the examination you want to analyse." },
      { to: { tab: "Analytics" }, act: "click", safe: true, title: "Analytics", body: "Open the Analytics tab. Everything on it is worked out from the marks, rounded down like every report." },
      { to: [{ css: "select[aria-label='Class']" }], act: "look", title: "One class or all",
        body: "Look at all classes or one class. Every chart, list and download then follows your choice." },
      { to: [{ css: "select[aria-label='Compare with']" }], act: "look", title: "Compare with an earlier examination",
        body: "Choose an earlier examination to see arrows for every change, a Progress section, the most improved and the biggest drops." },
      { to: [{ css: "nav[aria-label='Analysis sections']" }], act: "look", title: "Jump to a section",
        body: "Overview, Distribution, Subjects, Classes, Boys and girls, Candidates, Progress and Downloads. Press a subject, class or name to open it." },
      { to: [{ css: "#ins-downloads" }], act: "look", final: true, title: "Downloads",
        body: "Every report as PDF or Excel, or tick several and download them in one ZIP. The same reports are in the Report Centre." },
    ] },

  { id: "report-download-link", portal: "admin", cat: "Exams & results", icon: "Link2", route: "/main-exams",
    title: "Share results with the Report Download Link", summary: "One link for every learner: report form, transcript and individual reports, and who downloaded them.",
    steps: [
      { go: "/main-exams" },
      { to: { button: "Report download link" }, act: "click", safe: true, title: "Report download link",
        body: "Press Report download link. Learners open the link, sign in with their username and download their own documents." },
      { to: [{ css: "[role='radiogroup'][aria-label='What students can download']" }], act: "look", title: "What they can download",
        body: "Report form, Transcript or Both. Both open on their own without a View button. For the transcript you can also choose which examinations it includes." },
      { to: [{ guide: "rdl-personal" }], act: "look", title: "Individual reports",
        body: "Tick Progress report (every examination compared, subject by subject) and Performance report (one examination against the class). Learners see only their own marks and the class averages." },
      { to: [{ button: "Require passport photo" }], act: "look", title: "Rules",
        body: "The download window, the fee lock and the passport photo rule apply to every document on the link." },
      { to: [{ button: "Save" }], act: "click", final: true, title: "Save", body: "Press Save to publish your choices on the link." },
      { to: [{ button: ["Show history", "Hide"] }, { guide: "rdl-history" }], act: "click", safe: true, title: "Download history",
        body: "Show history lists who downloaded. By learner shows each learner once, with how many times and what they downloaded; Every download shows the full log. Export it to PDF or CSV." },
    ] },

  { id: "report-cards", portal: "admin", cat: "Exams & results", icon: "FileText", route: "/reports",
    title: "Print report cards", summary: "Choose the results and a class, then print or save as PDF.",
    steps: [
      { go: "/reports" },
      { to: { tab: "Report cards" }, act: "click", safe: true, title: "Report cards", body: "Open the Report cards tab." },
      { to: { css: ".dc-main select" }, act: "choose", title: "Which results", body: "Choose the assessment or main examination." },
      { to: { field: "Class" }, act: "choose", title: "Class", body: "Choose a class, or leave it to print every class." },
      { to: [{ tab: "Print centre" }], act: "look", title: "Print centre",
        body: "The Print centre tab has result slips (two learners on each A4 sheet), transcripts, the merit list and ten analysis reports such as the class broadsheet, subject analysis and the needs-support list." },
      { to: [{ button: ["Print class", "Print all classes"] }], act: "click", final: true, title: "Print",
        body: "Saves one PDF with a full report card for every learner. Each card has the school seal, a QR code and its own verification code, so anyone can check it is genuine." },
    ] },

  { id: "merit-analysis", portal: "admin", cat: "Exams & results", icon: "BarChart3", route: "/reports",
    title: "See the merit list and analysis", summary: "Overview, each learner's analysis, rankings, trends and predictions.",
    steps: [
      { go: "/reports" },
      { to: { css: ".dc-main select" }, act: "choose", title: "Which results", body: "Choose the assessment or main examination at the top." },
      { to: { tab: "Overview" }, act: "click", safe: true, title: "Overview", body: "Headline figures, key findings, grade spread, every subject by code, class comparison, the class × subject heat map, top learners, most improved and who needs support." },
      { to: { tab: "Learners" }, act: "click", safe: true, title: "Learners", body: "Search any learner and open their individual analysis: each subject against the mean and the class mean, position and change." },
      { to: { tab: "Merit list" }, act: "click", safe: true, title: "Merit list", body: "Students ranked by average, with positions per class and overall. Every subject shows the mark and, under it, the grade from your grading system. Download PDF prints each subject as mark (grade); CSV gives a mark and a grade column for every subject. AB papers have no grade." },
      { to: { tab: "Trends & predictions" }, act: "click", safe: true, title: "Trends & predictions", body: "How results moved across earlier examinations, and a projection for the next one." },
      { to: [{ tab: "Print centre" }], act: "look", title: "Print centre", body: "The Print centre prints the examination analysis, broadsheet, subject and class analyses and more on your letterhead, each with a verification code." },
    ] },

  { id: "report-centre", portal: "admin", cat: "Exams & results", icon: "FolderDown", route: "/report-centre",
    title: "Download any report", summary: "The Report centre has every report in one place.",
    steps: [
      { go: "/report-centre" },
      { to: [{ css: ".dc-main input[type='search']" }, { css: ".dc-main input" }], act: "type", example: "balances", title: "Search", body: "Type what you need, or pick a group." },
      { to: [{ css: ".dc-main .dc-panel" }], act: "look", title: "Pick options and download", body: "Each card asks only for what that report needs (an examination, a class, dates) and offers PDF, Excel or CSV." },
    ] },

  { id: "attendance-register", portal: "admin", cat: "Attendance & boarding", icon: "CalendarCheck", route: "/attendance-report",
    title: "Download the attendance register", summary: "Choose a date, session and class.",
    steps: [
      { go: "/attendance-report" },
      { to: { field: "Date" }, act: "type", example: "today", title: "Date", body: "Pick the day." },
      { to: { field: "Session" }, act: "choose", example: "Morning", title: "Session", body: "Choose Morning or Afternoon." },
      { to: { field: "Class" }, act: "choose", title: "Class", body: "Choose a class or All classes." },
      { to: { button: "Download register" }, act: "click", final: true, title: "Download", body: "Press Download register for a PDF with photos." },
    ] },

  { id: "give-leave", portal: "admin", cat: "Attendance & boarding", icon: "DoorOpen", route: "/leave-out",
    title: "Approve or give leave", summary: "Students' leave requests, and giving leave yourself.",
    steps: [
      { go: "/leave-out" },
      { to: [{ heading: "Leave requests" }], act: "look", title: "Requests", body: "Requests from students wait here. Approve or reject each one; the student gets a gate code when it is approved." },
      { to: { field: "Return within" }, act: "look", title: "Return time", body: "Choose how long approved students have to come back." },
      { to: { button: "Auto-approve list" }, act: "look", title: "Auto-approve", body: "Students on the auto-approve list get short leave approved straight away." },
      { to: { button: "Give leave" }, act: "click", safe: true, title: "Give leave yourself", body: "Give leave opens a form to send a student out without a request: pick the student, the type and the return time, then save." },
    ] },

  { id: "gate-code", portal: "admin", cat: "Attendance & boarding", icon: "ScanLine", route: "/gate",
    title: "Check a gate code", summary: "Confirm a student may leave or has come back.",
    steps: [
      { go: "/gate" },
      { to: { field: "Enter code" }, act: "type", example: "482913", title: "The code", body: "Type the code the student shows you." },
      { to: { button: "Verify" }, act: "click", final: true, title: "Verify", body: "Press Verify. It shows the student, the leave and when they must be back, and records the time out or in." },
      { to: [{ heading: "Gate register" }], act: "look", title: "Register", body: "Every movement of the day is listed here. Print report gives a copy." },
    ] },

  { id: "meal-cards", portal: "admin", cat: "Attendance & boarding", icon: "Utensils", route: "/meals",
    title: "Give meal cards", summary: "Assign meal cards to the students listed.",
    steps: [
      { go: "/meals" },
      { to: { field: "Search name, adm or card no." }, act: "type", example: "Form 1", title: "Who", body: "Search or filter to list the students who should get cards." },
      { to: { field: "Meals per day" }, act: "type", example: "3", title: "Meals per day", body: "How many meals each day." },
      { to: { field: "Number of days" }, act: "type", example: "90", title: "Days", body: "How many days the card lasts." },
      { to: { button: ["Assign to all listed", "Assign to matching"] }, act: "click", final: true, title: "Assign", body: "Press Assign to all listed (Assign to matching after a search). Students see their card and daily meal codes on their phone." },
    ] },

  { id: "fees-structure", portal: "admin", cat: "Fees", icon: "FileSpreadsheet", route: "/fees",
    title: "Set up a fee structure", summary: "Vote heads and amounts per term, published to parents.",
    steps: [
      { go: "/fees" },
      { to: { tab: "Fee structure" }, act: "click", safe: true, title: "Fee structure", body: "Open the Fee structure tab." },
      { to: { button: "New fee structure" }, act: "click", safe: true, title: "New", body: "Press New fee structure (or Make copy of last year's)." },
      { to: [{ heading: "Vote heads and amounts" }, { text: "Vote heads and amounts" }], act: "look", title: "Amounts", body: "Add each vote head (tuition, boarding, lunch…) with the amount for each term." },
      { to: [{ button: "Publish" }, { button: "Save as draft" }], act: "click", final: true, title: "Publish",
        body: "Save as draft while you work. Publish shares it, and you can send it to parents by SMS, WhatsApp and email." },
    ] },

  { id: "fees-billing", portal: "admin", cat: "Fees", icon: "Receipt", route: "/fees",
    title: "Bill students", summary: "Charge classes or individual students for a term.",
    steps: [
      { go: "/fees" },
      { to: { tab: "Billing" }, act: "click", safe: true, title: "Billing", body: "Open the Billing tab." },
      { to: [{ field: "Description, e.g. Tuition" }, { heading: "Bill students" }], act: "type", example: "Tuition", title: "Fee items", body: "Add each item with its amount (or start from the fee structure)." },
      { to: [{ text: "Classes" }], act: "look", title: "Who pays", body: "Tick the classes, or add individual students by name or admission number." },
      { to: { button: "Add charges" }, act: "click", final: true, title: "Bill", body: "Press Add charges. Tick Tell the students to send them a notice." },
    ] },

  { id: "fees-payment", portal: "admin", cat: "Fees", icon: "Wallet", route: "/fees",
    title: "Record a payment", summary: "Cash, cheque or a payment that came in without a match.",
    steps: [
      { go: "/fees" },
      { to: { tab: "Payments" }, act: "click", safe: true, title: "Payments", body: "Open Payments. M-Pesa and bank payments appear here by themselves; a number on the tab means some could not be matched to a student." },
      { to: { button: "Record payment" }, act: "click", safe: true, title: "Record payment", body: "Press Record payment for cash, cheques and other payments." },
      { to: [{ button: "Match" }, { field: "Search reference, student, payer or account" }], act: "look", title: "Unmatched payments",
        body: "For a payment marked Not matched, press Match and pick the student. Reverse undoes a wrong payment, with a reason." },
    ] },

  { id: "fees-statement", portal: "admin", cat: "Fees", icon: "Landmark", route: "/fees",
    title: "Import a bank statement", summary: "Read a statement file and match the payments.",
    steps: [
      { go: "/fees" },
      { to: { tab: "Bank statements" }, act: "click", safe: true, title: "Bank statements", body: "Open Bank statements." },
      { to: [{ button: "Read statement" }, { text: "Statement from" }], act: "look", title: "Choose the file", body: "Choose the bank and the statement file, then press Read statement." },
      { to: [{ button: "Match payments" }, { heading: "Import a statement" }], act: "look", final: true, title: "Check and match",
        body: "Check the lines: payments already recorded are skipped, and you pick the student for any line with no match. Then press Match payments." },
    ] },

  { id: "fees-locks", portal: "admin", cat: "Fees", icon: "Lock", route: "/fees",
    title: "Reminders and fee locks", summary: "Send reminders and pause features for overdue fees.",
    steps: [
      { go: "/fees" },
      { to: { tab: "Locks & notices" }, act: "click", safe: true, title: "Locks & notices", body: "Open Locks & notices." },
      { to: [{ text: "Pause features for overdue fees" }, { heading: "Fee locks" }], act: "look", title: "Fee locks", body: "Choose which features pause for overdue fees, and the grace period. Access returns as soon as payment is confirmed." },
      { to: [{ button: "Send reminder" }, { text: "Send a reminder now" }], act: "look", final: true, title: "Reminders", body: "Send a reminder now, or switch on automatic reminders every few days." },
    ] },

  { id: "send-notification", portal: "admin", cat: "Messages", icon: "Send", route: "/notifications",
    title: "Send a message to parents or students", summary: "In-app, SMS, WhatsApp or email, now or later.",
    steps: [
      { go: "/notifications" },
      { to: { tab: "Compose" }, act: "click", safe: true, title: "Compose", body: "Open the Compose tab." },
      { to: { button: "SMS" }, act: "look", title: "How to send", body: "Choose the channels: In-app, Email, SMS, WhatsApp. You can choose more than one." },
      { to: { button: "All students" }, act: "click", safe: true, title: "Who gets it", body: "Choose everyone, all students, all teachers, admins, one class or specific people." },
      { to: { field: ["Title", "e.g. Closing date for Term 3"] }, act: "type", example: "Closing date for Term 3", title: "Title", body: "A short title (optional)." },
      { to: { field: ["Message", "Write your notification"] }, act: "type", example: "School closes on Friday at 12 noon. Parents, please pick up your children on time.", title: "Message", body: "Write the message." },
      { to: { button: "Schedule" }, act: "look", title: "Now or later", body: "Send now, or Schedule it for a date and time." },
      { to: { button: "Send notification" }, act: "click", final: true, title: "Send", body: "Check it, then press Send notification. It is listed in History below." },
    ] },

  { id: "election", portal: "admin", cat: "Messages", icon: "Vote", route: "/student-council",
    title: "Run a student election", summary: "Create the election, positions and voting dates.",
    steps: [
      { go: "/student-council" },
      { to: { button: "Create election" }, act: "click", safe: true, title: "New election", body: "Press Create election." },
      { to: { field: ["Title", "e.g. Student council elections 2026"] }, act: "type", example: "Student council elections 2026", title: "Title", body: "Name the election." },
      { to: { field: "Description" }, act: "type", example: "Vote for your school captain and prefects.", title: "Description", body: "Optional: what students see on the elections page." },
      { to: { button: "Create election", last: true }, act: "click", final: true, title: "Create",
        body: "Press Create election. Then add positions, open applications, approve candidates and set the voting dates. Results publish to the ranks list." },
    ] },

  { id: "school-details", portal: "admin", cat: "Settings", icon: "School", route: "/school-settings",
    title: "Set your school's name, logo and officials", summary: "Used on every report, receipt and letterhead.",
    steps: [
      { go: "/school-settings" },
      { to: { field: ["e.g. Asumbi Teachers Training College", "School name"] }, act: "look", title: "School details", body: "Your school's full name, short name, code, address and website." },
      { to: { button: "Upload logo" }, act: "look", title: "Logo", body: "Upload logo (and the government logo and stamp if you use them). They print on reports and letters." },
      { to: { button: "Save school details" }, act: "click", final: true, title: "Save", body: "Press Save school details." },
      { to: [{ heading: "Officials" }], act: "look", title: "Officials and class teachers", body: "Add the principal and other officials with their signatures, and the class teachers. They sign report cards automatically." },
    ] },

  { id: "offline-ready", portal: "admin", cat: "Settings", icon: "WifiOff", route: "/offline-school",
    title: "Make a computer work without internet", summary: "Give an office computer a key so it keeps a copy.",
    steps: [
      { go: "/offline-school" },
      { to: { tab: "Computers" }, act: "click", safe: true, title: "Computers", body: "Admins: open Computers, make the school offline-ready and add a computer. Each computer gets its own key." },
      { to: { tab: "This computer" }, act: "click", safe: true, title: "On the office computer", body: "On the computer itself, open This computer." },
      { to: { field: ["Computer key", "XXXX-XXXX-XXXX-XXXX"] }, act: "look", title: "Enter the key", body: "Type the key the admin gave this computer." },
      { to: { button: "Use this key" }, act: "click", final: true, title: "Use the key",
        body: "Press Use this key. The computer makes its copy and keeps working when the internet is down; changes are sent when it is back. Finance works online only." },
    ] },

  { id: "portal-pages", portal: "admin", cat: "Settings", icon: "LayoutGrid", route: "/portal-pages",
    title: "Choose what students and teachers see", summary: "Switch portal pages on or off.",
    steps: [
      { go: "/portal-pages" },
      { to: [{ css: ".dc-main .dc-panel" }, { css: ".dc-main" }], act: "look", title: "Switch pages", body: "Turn a page off and it disappears from every student's or teacher's menu straight away. Turn it back on any time." },
    ] },

  /* ================================================================ TEACHER */
  { id: "teacher-tour", portal: "teacher", cat: "Getting started", icon: "Compass", route: "/teacher/dashboard",
    title: "Find your way around", summary: "The menu, Back and Home, Guides, dark mode and your profile.",
    steps: [{ go: "/teacher/dashboard" }, ...tour("teacher")] },

  { id: "teacher-marks", portal: "teacher", cat: "Marks & reports", icon: "PenSquare", route: "/teacher/marks",
    title: "Enter marks", summary: "Pick the assessment, subject and class, type the marks, save.",
    steps: [
      { go: "/teacher/marks" },
      { to: [{ css: ".me-chip", within: "Assessment" }, { heading: "Assessment", hint: true }], act: "click", safe: true, title: "1. Assessment", body: "Pick the assessment. The administrator creates them: if the list is empty, ask the office." },
      { to: [{ css: ".me-chip", within: "Subject" }, { heading: "Subject", hint: true }], act: "click", safe: true, title: "2. Subject", body: "Pick the subject." },
      { to: [{ css: ".me-chip", within: "Class" }, { heading: "Class", headingOnly: true, hint: true }], act: "click", safe: true, title: "3. Class", body: "Pick the class. The students' list opens." },
      { to: [{ css: ".dc-main table input" }, { css: ".dc-main table" }], act: "look", title: "Type the marks", body: "Type each student's mark. Moving down with Enter or Tab is quickest." },
      { to: { button: "Import Excel" }, act: "look", title: "Or from Excel", body: "Download the Template, fill it in, then Import Excel." },
      { to: { button: "Save all" }, act: "click", final: true, title: "Save", body: "Press Save all. Students see the marks straight away and get a notice." },
    ] },

  { id: "teacher-subject-report", portal: "teacher", cat: "Marks & reports", icon: "BarChart3", route: "/teacher/reports",
    title: "Download my subject report", summary: "Your subject's results as an official PDF.",
    steps: [
      { go: "/teacher/reports" },
      { to: { css: ".dc-main select" }, act: "choose", title: "Which results", body: "Choose the assessment." },
      { to: { button: "Download PDF" }, act: "click", final: true, title: "Download", body: "Press Download PDF for the report on the school letterhead." },
    ] },

  { id: "teacher-class-performance", portal: "teacher", cat: "Marks & reports", icon: "LineChart", route: "/teacher/dashboard",
    title: "See how a class performed", summary: "Your dashboard shows each subject and class.",
    steps: [
      { go: "/teacher/dashboard" },
      { to: { field: "Assessment" }, act: "choose", title: "Assessment", body: "Choose an assessment." },
      { to: { field: "Subject" }, act: "choose", title: "Subject", body: "Choose a subject." },
      { to: { button: "Download PDF" }, act: "look", title: "Download", body: "Download PDF saves the subject performance report." },
    ] },

  { id: "teacher-attendance", portal: "teacher", cat: "Attendance", icon: "CalendarCheck", route: "/teacher/attendance",
    title: "Take the class register", summary: "Mark who is present and save.",
    steps: [
      { go: "/teacher/attendance" },
      { to: { css: ".dc-main input[type='date']" }, act: "type", example: "today", title: "Date", body: "Today is chosen already. Change it to fill an earlier day." },
      { to: { css: ".dc-main select" }, act: "choose", title: "Session", body: "Choose the session." },
      { to: [{ css: ".dc-main table" }, { heading: "Register" }], act: "look", title: "Mark each student", body: "Mark each student present, absent or late. Search finds a student quickly." },
      { to: { button: "Save attendance" }, act: "click", final: true, title: "Save", body: "Press Save attendance. The office sees it in the attendance register." },
    ] },

  { id: "teacher-e-assessments", portal: "teacher", cat: "Exams", icon: "MonitorCheck", route: "/teacher/e-assessments",
    title: "My online exams and marking", summary: "Your e-assessments, questions and marking.",
    steps: [
      { go: "/teacher/e-assessments" },
      { to: { field: "Search title, subject or teacher" }, act: "type", example: "Maths", title: "Find an exam", body: "Search your e-assessments." },
      { to: [{ css: ".dc-main table" }, { css: ".dc-main .dc-panel" }], act: "look", title: "Questions and marking", body: "Open an e-assessment to add questions, see who submitted and mark the answers that need a teacher." },
    ] },

  { id: "teacher-exam-room", portal: "teacher", cat: "Exams", icon: "DoorOpen", route: "/teacher/exam-room",
    title: "Invigilate an exam room", summary: "See your room, start the paper and record attendance.",
    steps: [
      { go: "/teacher/exam-room" },
      { to: [{ css: ".dc-main .dc-panel" }, { css: ".dc-main" }], act: "look", title: "Your rooms", body: "Rooms you invigilate are listed with their papers and candidates. Mark attendance and report incidents here." },
    ] },

  { id: "teacher-password", portal: "teacher", cat: "My account", icon: "KeyRound", route: "/teacher/profile",
    title: "Change my password", summary: "Choose a new password from your profile.",
    steps: [
      { go: "/teacher/profile" },
      { to: { field: "Current password" }, act: "look", title: "Current password", body: "Type the password you use now." },
      { to: { field: "New password" }, act: "look", title: "New password", body: "Type a new password you will remember." },
      { to: { button: "Update password" }, act: "click", final: true, title: "Save", body: "Press Update password." },
      { to: [{ heading: "Fingerprint / face sign-in" }], act: "look", title: "Faster sign-in", body: "On your phone, set up fingerprint or face sign-in here." },
    ] },

  /* ================================================================ STUDENT */
  { id: "student-tour", portal: "student", cat: "Getting started", icon: "Compass", route: "/student",
    title: "Find your way around", summary: "The menu, Back and Home, Guides, dark mode and your profile.",
    steps: [{ go: "/student" }, ...tour("student")] },

  { id: "student-marks", portal: "student", cat: "Results", icon: "BarChart3", route: "/student/marks",
    title: "See my marks", summary: "Your marks per subject, grades and predicted grade.",
    steps: [
      { go: "/student/marks" },
      { to: [{ heading: "Subject breakdown" }], act: "look", title: "Each subject", body: "Your mark and grade in every subject." },
      { to: [{ heading: "Predicted grade" }], act: "look", title: "Predicted grade", body: "An estimate from your results so far. It is a guide, not a final grade." },
    ] },

  { id: "student-report-card", portal: "student", cat: "Results", icon: "FileText", route: "/student/report",
    title: "Download my report card", summary: "Your official report card as a PDF.",
    steps: [
      { go: "/student/report" },
      { to: [{ heading: "Report card" }], act: "look", title: "Your report card", body: "Your latest report card. If it is paused, the page says why (for example a fee balance)." },
      { to: [{ button: ["Download PDF", "Download", "Print"] }, { button: "Refresh" }], act: "look", title: "Download", body: "Download the official PDF. The school prints it with its seal, a QR code and a verification code." },
      { to: [{ css: ".srx-security" }, { heading: "Report card" }], act: "look", title: "Check it is genuine",
        body: "After you download, the document number and verification code show here. Anyone can scan the QR code, or open Verify a document on the school portal and type the code, to confirm the report card is real." },
    ] },

  { id: "student-exam", portal: "student", cat: "Exams", icon: "MonitorCheck", route: "/student/e-assessments",
    title: "Take an online exam", summary: "Open the exam, enter the code and answer.",
    steps: [
      { go: "/student/e-assessments" },
      { to: [{ css: ".dc-main .dc-panel" }, { heading: "E-assessments" }], act: "look", title: "Your exams", body: "Exams for your class are listed with their time. Press Start when it is open." },
      { to: [{ heading: "E-assessments" }], act: "look", title: "Exam rules", body: "Type the access code your teacher gives you. The exam is full-screen: leaving it is recorded, and it submits by itself when time runs out." },
    ] },

  { id: "student-exam-timetable", portal: "student", cat: "Exams", icon: "CalendarClock", route: "/student/timetable",
    title: "See my exam timetable", summary: "Dates, times and rooms of your papers.",
    steps: [
      { go: "/student/timetable" },
      { to: [{ heading: "Exam timetable" }], act: "look", title: "Your papers", body: "Every paper you sit, with the date, time and room." },
    ] },

  { id: "student-fees", portal: "student", cat: "Fees", icon: "Wallet", route: "/student/fees",
    title: "Pay fees and see my statement", summary: "Your balance, how to pay, and every payment.",
    steps: [
      { go: "/student/fees" },
      { to: [{ heading: "Pay now" }], act: "look", title: "Pay now", body: "Pay with M-Pesa from here. Use your admission number (or login ID) as the account." },
      { to: [{ heading: "Other ways to pay" }], act: "look", title: "Other ways", body: "Bank paybills and accounts your school accepts." },
      { to: [{ heading: "Statement" }], act: "look", title: "Statement", body: "Every charge and payment. Payments show here by themselves once the bank or M-Pesa confirms them." },
      { to: { tab: "Fee items" }, act: "click", safe: true, title: "Fee items", body: "What you are charged for, item by item." },
      { to: [{ button: "Statement (PDF)" }], act: "look", title: "Fee statement",
        body: "Download your official fee statement: every charge and payment with the running balance, and the balance in words. It has a verification code your parent or sponsor can check." },
    ] },

  { id: "student-leave", portal: "student", cat: "Boarding", icon: "DoorOpen", route: "/student/leave",
    title: "Ask for leave", summary: "Request a short stay, long leave or emergency leave.",
    steps: [
      { go: "/student/leave" },
      { to: { button: "Short stay" }, act: "click", safe: true, title: "Type of leave", body: "Choose Short stay (back the same day), Long leave (overnight) or Emergency." },
      { to: { field: ["Reason for leave", "For example, medical appointment"] }, act: "type", example: "Medical appointment", title: "Reason", body: "Say why you need to leave." },
      { to: { field: "Date" }, act: "type", example: "today+1", title: "When", body: "Pick the date…" },
      { to: { field: "Time" }, act: "type", example: "09:00", title: "Time", body: "…and the time you will leave." },
      { to: { button: "Submit request" }, act: "click", final: true, title: "Send",
        body: "Press Submit request. When it is approved you get a gate code: show it at the gate on the way out and back." },
    ] },

  { id: "student-meals", portal: "student", cat: "Boarding", icon: "Utensils", route: "/student/meals",
    title: "Use my meal card", summary: "Your card and today's meal codes.",
    steps: [
      { go: "/student/meals" },
      { to: [{ heading: "Today's meal codes" }], act: "look", title: "Meal codes", body: "Show today's code at the kitchen for each meal." },
      { to: { button: "Download card (PDF)" }, act: "look", title: "Download", body: "Download your meal card as an official PDF with the school seal and a QR code the kitchen can scan. Today's meal codes are not printed: they change every day." },
    ] },

  { id: "student-vote", portal: "student", cat: "Voting", icon: "Vote", route: "/student/council",
    title: "Vote or stand in an election", summary: "Apply as a candidate or cast your vote.",
    steps: [
      { go: "/student/council" },
      { to: { tab: "Elections" }, act: "click", safe: true, title: "Elections", body: "See the elections and their dates." },
      { to: { tab: "Apply" }, act: "click", safe: true, title: "Apply", body: "While applications are open, apply for a position here." },
      { to: { tab: "Vote" }, act: "click", safe: true, title: "Vote", body: "When voting opens, choose one candidate per position and submit. You can vote only once." },
    ] },

  { id: "student-profile", portal: "student", cat: "My account", icon: "UserRound", route: "/student/profile",
    title: "Update my details and password", summary: "Phone, email, photo and a new password.",
    steps: [
      { go: "/student/profile" },
      { to: { button: "Upload" }, act: "look", title: "Photo", body: "Upload a clear photo of yourself." },
      { to: { field: ["Phone number", "07XXXXXXXX"] }, act: "type", example: "0712345678", title: "Phone", body: "Type your phone number." },
      { to: { button: "Save details" }, act: "click", final: true, title: "Save details",
        body: "Press Save details. You can correct your profile once; after that changes go to the school office to approve." },
      { to: { field: "New password" }, act: "look", title: "New password", body: "Type your current password and a new one, then press Update password." },
    ] },
];

export const GUIDES = [...FIRST_GUIDES, ...MORE_GUIDES, ...DEEP_GUIDES].map((g) => (
  MORE_PAGES[g.id] ? { ...g, pages: [...(g.pages || []), ...MORE_PAGES[g.id]] } : g
));

export const GUIDE_BY_ID = Object.fromEntries(GUIDES.map((g) => [g.id, g]));

export const CATEGORY_ORDER = {
  admin: ["Getting started", "Students", "Staff & users", "Exams & results", "Learning (LMS)", "Timetables", "Professional documents", "Marketplace", "Live classes", "Teaching practice", "Attendance & boarding", "Fees", "Messages", "Settings", "My account"],
  teacher: ["Getting started", "Courses (LMS)", "Marks & reports", "Attendance", "Exams", "Professional documents", "Marketplace", "Live classes", "Timetable", "My account"],
  student: ["Getting started", "Learning (LMS)", "Live classes", "Results", "Exams", "Timetable", "Attendance", "Fees", "Boarding", "Voting", "My account"],
};

/* rough time to watch a guide in Show me */
export const guideMinutes = (g) => Math.max(1, Math.round(g.steps.length * 7 / 60));
