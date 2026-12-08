import { SITE } from "./site.js";

/* =========================================================
   LANDING CONTENT: single source of truth for the public site
   (home page, feature pages, plans page, JSON-LD, sitemap, llms.txt).
   Every claim below maps to a feature that exists in the product today.
   Do not add figures (number of schools, students, uptime) or
   certifications until they can be backed.
   After editing, run: node scripts/sync-landing-seo.mjs
   (updates the static copy in index.html). The build regenerates the
   prerendered pages, sitemap.xml, llms.txt and llms-full.txt itself.
========================================================= */

export const SITE_URL = SITE.url.replace(/\/$/, "");
export const LOGO = `${SITE_URL}/assets/doravo-core-lockup.png`;
export const OG_IMAGE = `${SITE_URL}/assets/og-image.png`;
/* Bump when the page content changes (freshness signal for search and AI engines). */
export const LAST_UPDATED = "2026-12-05";
export const LAST_UPDATED_LABEL = "5 December 2026";
export const COMPANY_SITE = "https://www.doravo.co.ke";

/* ---------------- proof ---------------- */
export const PROOF = ["Asumbi TTC", "Eregi TTC", "Kwale TTC"];
export const PROOF_LINE = "Doravo Core has been tried at Asumbi TTC, Eregi TTC and Kwale TTC, and it worked successfully.";

/* ---------------- definition (the passage answer engines lift) ---------------- */
export const DEFINITION =
  "Doravo Core is a cloud-based school management system with online exams built in, made by Doravo in Kenya. It keeps admissions, student and staff records, timed online and secure offline exams, report cards, timetables and course registration, attendance, school fees with M-Pesa, card and bank payments, boarding, a learning management system (LMS) and parent and staff notifications in one branded workspace for each school or college.";

export const FACTS = [
  ["Product", "Doravo Core, by Doravo"],
  ["Category", "School management system with online exams (e-assessments) and an LMS"],
  ["Made in", "Kenya, for schools, colleges and teacher training colleges"],
  ["Delivery", "Web application for any modern browser on a computer, tablet or phone, plus the Doravo Core app for Android phones (APK) and for Windows computers (installer or portable), downloaded from doravocore.co.ke; on iPhone, iPad and Mac it opens in Safari, Chrome or Edge. Students and teachers keep their own records offline, and approved school-office computers keep working when the internet is down"],
  ["Payments", "M-Pesa (STK push and paybill), cards through Pesapal, and bank notifications"],
  ["Portals", "Administrator, teacher and student, each showing only what that role may see"],
  ["Plans", "Basic, Standard and Premium, or single modules"],
  ["Get a demo", `WhatsApp ${SITE.whatsappDisplay} or ${SITE.email}`],
];

export const STATS = [
  ["13", "modules", "Switch on only the ones your school needs, page by page."],
  ["3", "portals", "Administrator, teacher and student."],
  ["16", "exam reports", "From class rankings to grade distribution."],
  ["3", "payment routes", "M-Pesa, card and bank, matched to each student."],
];

/* ---------------- the installable phone app for students and teachers (update 8) ---------------- */
export const PHONE_APP = {
  answer: "Yes. Students and teachers install the Doravo Core app for Android (or the Windows app on a computer), sign in once, and stay signed in for 30 days of use. The app shows their own timetable, notifications, results, report card, fees, leave and attendance with no internet, and updates itself.",
  features: [
    ["A real app", "Download the Doravo Core app for Android (about 0.2 MB) or Windows from this page. It opens straight into your school's Doravo, with no browser bar and no link to type again."],
    ["Works with no internet", "Timetable, notifications, released results, report card, fee balance and statement, leave status and attendance history open offline, and also when the school server cannot be reached."],
    ["Updates by itself", "New Doravo features appear at once. A new app version downloads in the background and installs when you leave the app."],
    ["Stays signed in", "Students and teachers stay signed in for 30 days, and every use online starts the 30 days again. Office accounts keep their short sign-in."],
    ["Asks again when it matters", "Paying fees, voting, changing contact details, saving marks, downloading an official report and starting an exam need the password, fingerprint or face again."],
    ["Nothing left behind", "Exams are never saved on a phone. Signing out wipes everything the app saved, and the next person to sign in on that phone starts empty."],
  ],
  steps: [
    ["Android", "Tap Download for Android below (or on the line at the top of the page on your phone), open Doravo-Core.apk and tap Install."],
    ["Windows computer", "Download Doravo Core for Windows below: the installer adds it to the Start menu and desktop, and the portable version runs without installing."],
    ["iPhone, iPad and Mac", "There is no app to install yet: open your school's Doravo link in Safari, Chrome or Edge. Everything works the same in the browser."],
  ],
};

/* ---------------- downloadable apps (update 25; update 30: GitHub Releases) ----------------
   Every download link lives here. The files are on GitHub Releases (savorscopesoln-stack/doravo-apps); the
   links always give the newest release, so nothing here changes when a new version is published
   (apps/release/publish.mjs). The installed apps update themselves from the same release.
   /downloads/Doravo-Core.apk on this site forwards to the same file (vercel.json), for old links. */
export const APP_RELEASES = "https://github.com/savorscopesoln-stack/doravo-apps/releases/latest/download";
export const APP_VERSION = "1.5.0";   // shown until GitHub answers; then the page shows the versions in the newest GitHub release (1.5.0)
/* Update 36: the printed user manual, served from this site (public/downloads). */
export const USER_MANUAL = { href: "/downloads/Doravo-Core-User-Manual.pdf", file: "Doravo-Core-User-Manual.pdf", edition: "December 2026",
  text: "The Doravo Core user manual explains every page for administrators, teachers, students and finance, step by step, with screenshots." };
/** The first app version that updates itself. Older apps are asked to install the new version once. */
export const APP_SELF_UPDATING = "1.2.0";
export const APP_DOWNLOADS = [
  {
    id: "android", icon: "phoneLock", platform: "Android", title: "Doravo Core for Android",
    needs: "Android 7.0 or newer", size: "0.2 MB", file: "Doravo-Core.apk",
    href: `${APP_RELEASES}/Doravo-Core.apk`,
    button: "Download for Android",
    steps: [
      "Open this page on the phone and tap Download for Android. If Chrome warns that the file can harm the device, tap Download anyway.",
      "Open Doravo-Core.apk from the notification, or from Files, then Downloads.",
      "If the phone says it is not allowed to install apps from this source, tap Settings, turn on Allow from this source, then go back.",
      "Tap Install, then Open, and sign in with the username and password from your school. If Play Protect asks, tap More details, then Install anyway.",
      "From now on the app updates itself: new versions download while you use it and install when you leave it.",
    ],
  },
  {
    id: "windows", icon: "monitor", platform: "Windows", title: "Doravo Core for Windows",
    needs: "64-bit Windows 10 or 11", size: "100 MB", file: "Doravo-Core-Setup.exe",
    href: `${APP_RELEASES}/Doravo-Core-Setup.exe`,
    button: "Download the installer",
    steps: [
      "Click Download the installer.",
      "Open Doravo-Core-Setup.exe from Downloads. If the browser says the file is not commonly downloaded, choose Keep.",
      "If Windows shows Windows protected your PC, click More info, then Run anyway.",
      "Choose Only for me, click Next and Install, then Finish. Doravo Core opens and stays in the Start menu and on the desktop.",
      "From now on it updates itself: new versions download while Doravo is open and install when you close it.",
    ],
  },
  {
    id: "portable", icon: "save", platform: "Windows, no installing", title: "Doravo Core portable",
    needs: "64-bit Windows 10 or 11", size: "99 MB", file: "Doravo-Core-Portable.exe",
    href: `${APP_RELEASES}/Doravo-Core-Portable.exe`,
    button: "Download portable",
    steps: [
      "Click Download portable.",
      "Put Doravo-Core-Portable.exe on the desktop, in a folder or on a flash disk. Nothing is installed and no administrator password is needed.",
      "Double-click it to open Doravo Core. If Windows protected your PC appears, click More info, then Run anyway. It takes a few seconds longer to open than the installed app.",
      "It updates itself too: the new version is downloaded while it is open and replaces the file when you close it.",
    ],
  },
];
export const APPS_INTRO = "The Doravo Core apps open your school's Doravo sign-in in their own window, with no browser bar. Everything inside is the same Doravo you use in a browser, kept up to date by Doravo, so new features arrive at once. The apps also update themselves: a new app version downloads while you use it and installs when you close it. Files you download, such as report cards and receipts, are saved in Downloads, in a folder called Doravo.";
export const APPS_NOTE = "On an iPhone, iPad or Mac there is nothing to download: open your school's Doravo link in Safari, Chrome or Edge. The Windows apps are not yet signed with a paid Microsoft certificate, which is why Windows asks you to confirm the first time.";

/* ---------------- modules (cards on the home page; each with a page) ---------------- */
export const FEATURE_INDEX = [
  { slug: "online-exams", name: "Online exams", icon: "monitor", short: "Timed e-assessments and main examinations, one device per exam token, shared marking with optional AI suggestions.", chips: ["E-assessments", "Main exams", "Marking board", "AI marking"] },
  { slug: "offline-exams", name: "Secure offline exams", icon: "wifiOff", short: "Papers downloaded over school Wi-Fi and sat with the internet off, with invigilators, rooms and Safe Exam Browser.", chips: ["No internet needed", "Invigilation", "Safe Exam Browser"] },
  { slug: "report-cards", name: "Results & report cards", icon: "fileCheck", short: "Report cards on one A4 page, transcripts, 16 ready-made exam reports and results sent to students.", chips: ["Report cards", "Transcripts", "Class rankings"] },
  { slug: "school-fees", name: "Fees & finance", icon: "wallet", short: "Fee structures, invoices, M-Pesa, card and bank payments matched to the student, receipts and statements.", chips: ["M-Pesa", "Fee structures", "Receipts"] },
  { slug: "lms", name: "Learning (LMS)", icon: "book", short: "Courses, lessons, assignments, quizzes, gradebook, planner and announcements, with offline use and a guardian view.", chips: ["Courses", "Quizzes", "Gradebook"] },
  { slug: "attendance", name: "Attendance", icon: "calendar", short: "Class registers and QR check-in with a rotating 4-digit passcode, with an optional location check.", chips: ["QR check-in", "Registers", "Reports"] },
  { slug: "boarding", name: "Boarding & welfare", icon: "home", short: "Leave-out requests, gate passes scanned out and back in, single-use meal codes and kitchen records.", chips: ["Leave-out", "Gate", "Meals"] },
  { slug: "student-elections", name: "Student elections", icon: "vote", short: "Online student council elections: applications, voter conditions, live turnout and results.", chips: ["Applications", "Voting", "Results"] },
  { slug: "practicum", name: "Practicum", icon: "clipboard", short: "Teaching practice and attachment for colleges: placements, assessments and records in one place.", chips: ["Teaching practice", "Assessments"] },
  { slug: "live-classes", name: "Live classes", icon: "play", short: "Teach live online: screen sharing, a shared whiteboard, notes shown page by page, polls and attendance. Sell your own classes to the public.", chips: ["Screen sharing", "Whiteboard", "Attendance", "Sell classes"] },
  { slug: "professional-documents", name: "Professional documents", icon: "pen", short: "Schemes of work, lesson plans and records of work in the official format, built from the KICD curriculum designs (Grades 1 to 10 and the DTE), with research-based teaching approaches and HoD approval.", chips: ["Schemes of work", "Lesson plans", "Records of work", "Approval"] },
  { slug: "marketplace", name: "Marketplace", icon: "money", short: "Exam papers, assignments and question sets with marking schemes, written by verified Kenyan teachers, checked by Doravo and bought with M-Pesa.", chips: ["Exam papers", "Marking schemes", "M-Pesa", "Teachers earn"] },
  { slug: "timetabling", name: "Timetabling", icon: "clock", short: "A class timetable generated without clashes, a course bulletin where students register for units, and the paper exam timetable.", chips: ["Timetable generator", "Course registration", "Exam timetable"] },
];

/* Always included (Core); listed on the home page without a page of its own. */
export const CORE_ITEMS = ["Students and admissions", "Teachers and staff", "Users and roles", "Graduation", "Notifications by SMS, WhatsApp and email", "School settings and branding", "Curriculum setup for your institution type", "Bulk import from spreadsheets", "School website editor", "Interactive guides that show each task on the real screens"];

/* ---------------- e-assessment spotlight ---------------- */
export const SPOT_STEPS = [
  ["Set the assessment", "Teachers write multiple-choice and written questions and schedule the paper from their own portal."],
  ["Students sit it on one device", "Each exam token locks to the first device that opens it. The paper is timed and answers save as students work."],
  ["Or sit it with the internet off", "With Secure Offline Exams, papers download over school Wi-Fi and are sat offline in a supervised room, then sync after the last paper."],
  ["Marking is shared out and tracked", "Written answers are allocated across teachers with live progress. Optional AI suggestions can be accepted or changed by the teacher."],
  ["Results flow to the report card", "Marks go back to each student's record, into 16 exam reports and onto a one-page A4 report card."],
];

export const ROLES = [
  ["Principals and administrators", "Run students, staff, fees and daily operations from one workspace, with sub-administrators limited to the pages you grant."],
  ["Teachers", "Registers, marks entry, assessments, marking and courses in one portal, branded to your school."],
  ["Examinations officers", "Schedule assessments and main examinations, build the paper exam timetable without clashes, assign invigilators and rooms, and follow marking as it happens."],
  ["Bursars and finance staff", "Publish fee structures, see payments arrive from M-Pesa, card and bank, and issue receipts and statements."],
  ["Students", "Register for courses, see their own timetable, sit exams, see results and report cards, pay fees, check in to class and vote, from a single portal."],
];

export const TRUST = [
  ["Role-based access", "Administrators, teachers and students each see only their own portal; sub-administrators see only the pages they are granted."],
  ["Fingerprint or face sign-in", "Passkey sign-in is supported on devices that offer it, alongside the usual password."],
  ["One device per exam", "An exam token binds to the first device that opens it, so a second device cannot take the same sitting."],
  ["A workspace per school", "Each school has its own workspace, so one school's login has no reach into another's records."],
  ["Confirm it's you", "Paying fees, voting, changing a phone number or email, saving marks and downloading an official report ask for the password, fingerprint or face again. So does anything done more than 12 hours after the password was last entered."],
  ["Exams never kept on a phone", "Office accounts sign out after 30 idle minutes and within 24 hours. The student and teacher app keeps only that person's own read-only records, never exams, and wipes them at sign-out."],
];

export const KENYA = [
  ["M-Pesa built in", "STK push from the student portal and paybill payments with the admission number as the account, both confirmed by Safaricom."],
  ["Kenyan banks", "Payment notifications from Equity (Jenga), KCB (Buni) and Co-op Bank, and any other bank that sends notifications."],
  ["CBE, CBET and KNEC grading", "Report cards for teacher training colleges, CBE junior and senior schools (EE1 to BE2 with points, no positions), TVET CBET (Competent or Not Yet Competent) and KNEC modular courses."],
  ["Made for colleges too", "Practicum for teaching practice, KNEC assessment numbers on admission records, and graduation records."],
  ["SMS and WhatsApp", "Fee structures, results links and notices reach students and parents by SMS, WhatsApp, email or in the app."],
  ["Built for unreliable internet", "Papers can be sat offline in the exam room. Office computers the admin approves keep working with no internet and send their changes when it returns, and exam mode locks student phones to the exam page on time, even offline."],
];

export const COMPARE = {
  caption: "Doravo Core compared with paper registers and spreadsheets",
  cols: ["Task", "Paper and spreadsheets", "Doravo Core"],
  rows: [
    ["Student records", "Files and spreadsheets in different offices", "One record per student, from admission to graduation"],
    ["Exams", "Printed papers, hand marking and hand-added totals", "Timed online or offline papers, shared marking and automatic totals"],
    ["Report cards", "Typed or filled one by one", "Generated from the marks, one A4 page per student"],
    ["Fees", "Receipt books and bank slips matched by hand", "M-Pesa, card and bank payments matched to the student, with receipts"],
    ["Timetable", "Weeks of work on a board, redone when a teacher changes", "Generated in minutes without clashes, edited by hand and published to every portal"],
    ["Course registration", "Forms and queues at the registrar's office", "Students register online from the bulletin, with clashes and full classes shown before they choose"],
    ["Attendance", "Paper registers counted at the end of term", "QR or passcode check-in with ready reports"],
    ["Boarding", "Gate books and meal lists", "Gate passes scanned out and back in, single-use meal codes"],
    ["Communication", "Notes and phone calls one at a time", "SMS, WhatsApp, email and in-app notices to whole groups"],
  ],
};

export const HOW = [
  ["Message us on WhatsApp", "Tell us about your school, the number of learners and what you want to manage."],
  ["See a live demo", "We walk you through exams, report cards, fees and the portals your team will use."],
  ["Go live with your branding", "We set up your school with your logo and colours, import your records and help your staff get started."],
];

/* ---------------- plans (mirrors backend/utils/moduleRegistry.js PLANS) ---------------- */
export const PLANS = [
  {
    key: "basic", name: "Basic", tagline: "The records, registers and fees every school needs.",
    includes: ["Core: students, staff, academics and report cards, notifications, school settings", "Attendance: registers, reports and QR / passcode check-in", "Fees & Finance: fee structures, invoices, M-Pesa and card payments, receipts and statements"],
    sms: "1,000 SMS a month",
  },
  {
    key: "standard", name: "Standard", tagline: "Adds exams, learning and campus life.", featured: true,
    includes: ["Everything in Basic", "Examinations: e-assessments, main examinations, marking board and examination wallet", "Learning (LMS): courses, assignments, quizzes and gradebook", "Boarding & Welfare: leave-out, gate, meals and kitchen", "Timetabling: class timetable generator, course registration and exam timetable", "Student elections and the school website editor"],
    sms: "5,000 SMS a month",
  },
  {
    key: "premium", name: "Premium", tagline: "Everything, including offline exams and AI marking.",
    includes: ["Everything in Standard", "AI-assisted marking", "Secure offline exams and invigilation", "Practicum (teaching practice and attachment)", "LMS standard: discussions, learning paths, competency tracking and analytics, plus offline use and the guardian view"],
    sms: "20,000 SMS a month",
  },
];
export const PLAN_NOTE = "Modules can also be switched on one at a time, and single pages inside a module can be switched off. Prices depend on your school; message us for a quote.";
export const PLAN_MATRIX = {
  caption: "Modules included in each Doravo Core plan",
  cols: ["Module", "Basic", "Standard", "Premium"],
  rows: [
    ["Core (students, staff, report cards, notifications)", 1, 1, 1],
    ["Attendance", 1, 1, 1],
    ["Fees & Finance", 1, 1, 1],
    ["Interactive guides (Show me and Guide me)", 1, 1, 1],
    ["Professional documents (schemes, lesson plans, records of work)", 1, 1, 1],
    ["Marketplace (buy and sell revision papers)", 1, 1, 1],
    ["Online exams and main examinations", 0, 1, 1],
    ["Learning (LMS) base", 0, 1, 1],
    ["Boarding & Welfare", 0, 1, 1],
    ["Timetabling and course registration", 0, 1, 1],
    ["Student elections", 0, 1, 1],
    ["School website editor", 0, 1, 1],
    ["AI-assisted marking", 0, 0, 1],
    ["Secure offline exams and invigilation", 0, 0, 1],
    ["Practicum", 0, 0, 1],
    ["LMS standard and add-ons", 0, 0, 1],
    ["Live classes (sold separately, any plan)", "Add-on", "Add-on", "Add-on"],
    ["SMS a month", "1,000", "5,000", "20,000"],
  ],
};

/* ---------------- FAQ (answer-first: each answer opens with a direct, self-contained sentence) ---------------- */
export const FAQ_GROUPS = [
  ["About Doravo Core", [
    ["What is Doravo Core?", DEFINITION],
    ["What is a school management system?", "A school management system is software that keeps a school's student records, staff, timetables, attendance, exams, fees and communication in one place instead of separate spreadsheets and paper files. Doravo Core is a school management system with online exams and an LMS built in."],
    ["Which schools is Doravo Core for?", "Doravo Core is built for Kenyan teacher training colleges, primary, junior and senior schools, TVET colleges and technical training institutes, and for international schools teaching Cambridge, Pearson Edexcel, IB or American curricula. Each institution is set to its type, so report cards, grading and rubrics follow its curriculum, with practicum, boarding and M-Pesa fee payments included."],
    ["Does Doravo Core support CBC and CBE?", "Yes. Primary, junior and senior schools get CBE report cards with the performance levels EE, ME, AE and BE (or the KNEC levels EE1 to BE2 and their points), no class positions, and a block for the seven core competencies and eight national values that the class teacher rates each term. EE, ME, AE and BE rubric templates cover projects, oral work and community service learning."],
    ["Does Doravo Core support TVET CBET assessment?", "Yes. TVET trainers enter formative and summative marks for theory and practice in each unit of competency. Doravo Core weighs formative work at 60% and summative at 40%, applies the theory to practical share for the unit, and marks a trainee Competent only when theory, practical and the overall mark all reach the pass marks. Ratings run from Attained Mastery to Not Yet Competent."],
    ["Does Doravo Core work for international schools?", "Yes. Cambridge schools get IGCSE grades A* to G and A Level grades A* to E, Pearson Edexcel schools get the 9 to 1 scale, IB schools get grades 1 to 7, and American schools get letter grades with a GPA. Report cards use the right wording for the curriculum and show no class positions unless the school turns them on."],
    ["Can I print a progress report across all exams?", "Yes. The progress report shows every examination a learner has done in date order, with the average, result and change from the exam before, and every subject across the exams with its trend, best and mean mark. It prints one page per learner as a PDF or as an Excel workbook for a whole class."],
    ["Has Doravo Core been used in real schools?", PROOF_LINE + " Ask us for a conversation with them during your demo."],
    ["Does Doravo Core work on phones?", "Yes. Doravo Core runs in any modern browser on a phone, tablet or computer, and there is a Doravo Core app for Android phones and Windows computers. On an iPhone, iPad or Mac it runs in Safari, Chrome or Edge, and the timetable, results and fee balance still open without internet."],
    ["How do staff and students learn to use Doravo Core?", "Doravo Core shows them. Press Guides at the top of any page and pick a task, such as admitting a student, entering marks, sending an SMS to parents or asking for leave. Show me plays it on the real screens: a pointer moves to each button and field and examples are typed in. Guide me points at each step and waits while the person does it. Guides never save anything for you, and each school also gets the full printed user manual."],
    ["Can students and teachers install Doravo Core as an app?", "Yes. Android phones and Windows computers download the Doravo Core app from the Download the apps section of doravocore.co.ke (on an Android phone or a Windows computer, a line at the top of the page links straight to the right file). The apps show the same Doravo and update themselves. On an iPhone, iPad or Mac, open the school's Doravo link in Safari, Chrome or Edge."],
    ["Is there a Doravo Core user manual?", "Yes. The full user manual (PDF) can be downloaded from doravocore.co.ke under Download the apps. It covers every page for administrators, teachers, students and finance, and the Guides button inside Doravo shows each task on the real screens."],
    ["How do I install the Doravo Core app on Android?", "Open doravocore.co.ke on the phone, go to Download the apps and tap Download for Android. Open Doravo-Core.apk from the notification, allow installs from this source if the phone asks, then tap Install and Open. It needs Android 7.0 or newer and is about 0.2 MB."],
    ["Do the Doravo Core apps update themselves?", "Yes. New Doravo features appear in the apps at once, because the apps show the live Doravo site. When the app itself gets a new version, it downloads in the background while you use the app and installs when you close it (on Android: when you leave the app). On Android the phone asks once to allow Doravo to install updates. Apps from before version 1.2.0 show a line asking you to install the new version once."],
    ["How do I install Doravo Core on a Windows computer?", "Go to Download the apps on doravocore.co.ke and click Download the installer. Open the Doravo-Core-Setup file; if Windows shows Windows protected your PC, click More info, then Run anyway. Choose Only for me and Install. For a computer where you cannot install programs, download the portable version and double-click it. Both need 64-bit Windows 10 or 11. Both versions update themselves when Doravo is closed."],
    ["What works without internet in the Doravo app?", "The timetable, notifications, released results and report card, fee balance and statement, leave status and attendance history open with no internet, showing when they were last updated. Payments, changes and exams need the internet. Everything refreshes automatically when the phone reconnects."],
    ["Can the school office keep working when the internet is down?", "Yes. The admin approves the office computers that should work offline, and each one keeps a copy of what the person signed in on it may see: students, classes, attendance, marks and exams, report cards, timetables, fees, boarding, leave and notifications. With no internet, staff keep working and their changes wait on that computer, then go out by themselves when the internet is back. If someone changed the same register or mark sheet online in the meantime, nothing is overwritten: the admin chooses which version to keep. M-Pesa and card payments, a first sign-in and sitting exams still need the internet."],
    ["How long do students and teachers stay signed in?", "Thirty days on their own phone, and every use online starts the 30 days again. Paying fees, voting, changing contact details, saving marks, downloading an official report and starting an exam ask for the password, fingerprint or face again, as does anything done more than 12 hours after the password was last entered."],
    ["Who makes Doravo Core?", "Doravo Core is built and operated by Doravo, a Kenyan company whose mission is Moving Education Forward."],
  ]],
  ["Exams and results", [
    ["Can Doravo Core run online exams?", "Yes. Teachers create and schedule timed e-assessments and main examinations, students sit them on one device per exam token, and markers receive camera and screen evidence. Marking is shared across teachers and results go straight to each student's record."],
    ["Can students sit exams without internet?", "Yes, with the Secure Offline Exams add-on. Papers are downloaded over the school Wi-Fi, sat with the internet off on encrypted local storage under an invigilator, and synced after the last paper. Safe Exam Browser settings are managed from the admin portal."],
    ["Can the school lock phones to the exam page during exams?", "Yes. Exam mode lets the admin switch every student phone and signed-out computer to the Take exam page only, either straight away or for periods scheduled ahead. Each device saves the schedule while online, so it locks on time even with no internet. Teachers and office staff who sign in with their password keep the normal app."],
    ["Does Doravo Core mark exams automatically?", "Multiple-choice questions are marked automatically. Written answers are shared out to teachers, and the optional AI marking add-on suggests marks that the teacher accepts or changes."],
    ["Does Doravo Core produce report cards?", "Yes. Report cards are generated from the marks and fit on one A4 page, with transcripts and 16 ready-made exam reports such as class rankings, subject analysis and grade distribution. Results links can be sent to students by SMS."],
  ]],
  ["Fees and payments", [
    ["Does Doravo Core accept M-Pesa?", "Yes. Students can pay by M-Pesa STK push from their portal or through the school's paybill using the admission number as the account. Card payments go through Pesapal, and Equity, KCB and Co-op Bank payment notifications are supported. Each payment is matched to the student and a receipt is issued once it is confirmed."],
    ["Can unpaid fees stop a student from registering for courses?", "Yes, if the school chooses. Under Fees, Locks and notices, the bursar can pause course registration for students with overdue fees, or set a share of fees, for example 50%, that opens registration once it is paid. The student sees how much more to pay, dropping a course is never blocked, and a payment reopens registration automatically."],
    ["How does Doravo Core handle school fees?", "Fees are tracked against your school's own fee structures and terms. Fee structures can be shared as a link or PDF by SMS, WhatsApp or email, and each student has invoices, receipts and a statement."],
  ]],
  ["Daily operations", [
    ["How does Doravo Core take attendance?", "Teachers keep class registers, and students can check in by scanning a QR code that comes with a rotating 4-digit passcode. A location check can be switched on or off by the school."],
    ["Can Doravo Core generate a school timetable?", "Yes. The Timetabling module takes your week, classes, rooms, teachers and lessons, including double lessons and teachers' days off, and places every lesson without a teacher, class or room being booked twice. You can move or lock lessons by hand and then publish, so each teacher and student sees their own timetable."],
    ["Can students register for courses online?", "Yes. Colleges and TVETs publish a course bulletin each semester; students pick units online, see clashes and full classes before they register, and get a personal timetable. The registrar sees every registration and can export the lists."],
    ["Can Doravo Core make the exam timetable?", "Yes. Doravo Core schedules the papers so that no student sits two at once, spreads each student's papers across the days, and allocates rooms and invigilators. Students see their own exam timetable."],
    ["Does Doravo Core support boarding schools?", "Yes. It handles leave-out requests and approvals, gate passes scanned out and back in, single-use meal codes and kitchen records, so movement and meals are recorded alongside academic data."],
    ["Does Doravo Core have an LMS?", "Yes. The Learning module has courses, lessons, assignments, quizzes, a gradebook, a planner and announcements. Higher tiers add discussions, learning paths, competency tracking, analytics, offline use and a read-only guardian view."],
    ["Can students vote in school elections online?", "Yes. The Voting module runs student council elections: candidate applications, voter conditions, live turnout and results."],
    ["Can parents follow their child's progress?", "Parents can receive fee structures, results links and notices by SMS, WhatsApp or email, and with the LMS guardian view they get a private read-only link to follow a student's learning."],
  ]],
  ["Plans, security and getting started", [
    ["How much does Doravo Core cost?", "Doravo Core comes in three plans, Basic, Standard and Premium, and modules can also be added one at a time. Prices depend on the school, so message Doravo on WhatsApp for a quote."],
    ["How secure is Doravo Core?", "Access is role-based, passkey sign-in (fingerprint or face) is supported, office accounts sign out after 30 idle minutes, students and teachers confirm with their password, fingerprint or face before paying, voting, saving marks or downloading official reports, each school has its own workspace, and an exam token works on one device only. We do not claim certifications we have not earned; ask about hosting and data handling in your demo."],
    ["Can we switch off parts of a module we do not use?", "Yes. Besides whole modules, every page inside a module can be switched off for your school. If a page that others rely on is switched off, for example the class register that feeds attendance reports, Doravo shows which pages will stop working before the change is saved."],
    ["Can we bring our existing records?", "Yes. Student and staff records can be bulk imported from spreadsheets, so you do not retype them."],
    ["Can each school keep its own branding?", "Yes. Your logo, colours and report cards appear across your login screen, portals and printed documents. School groups get a dedicated workspace per campus."],
    ["How do I request a demo?", `Message Doravo on WhatsApp at ${SITE.whatsappDisplay} or email ${SITE.email}. We will arrange a walkthrough for your school.`],
  ]],
];
export const FAQS = FAQ_GROUPS.flatMap(([, items]) => items);

/* ---------------- SEO + AEO ---------------- */
export const TITLE = "School Management System with Online Exams in Kenya | Doravo Core";
export const DESC =
  "Kenyan school management system with online and offline exams, report cards, timetables, course registration, M-Pesa fees, attendance and an LMS. Request a demo.";

export const ORG = () => ({
  "@type": "Organization", "@id": `${SITE_URL}/#org`, name: "Doravo", alternateName: ["Doravo Core", "DoravoCore"],
  slogan: "Moving Education Forward", url: `${SITE_URL}/`, sameAs: [COMPANY_SITE],
  logo: { "@type": "ImageObject", url: LOGO }, email: SITE.email, telephone: `+${SITE.whatsapp}`,
  areaServed: { "@type": "Country", name: "Kenya" },
  knowsAbout: ["school management systems", "online examinations", "e-assessments", "learning management systems", "school fees management", "M-Pesa payments"],
  contactPoint: { "@type": "ContactPoint", contactType: "sales", telephone: `+${SITE.whatsapp}`, email: SITE.email, areaServed: "KE", availableLanguage: ["English", "Swahili"] },
});

export const APP = () => ({
  "@type": "SoftwareApplication", "@id": `${SITE_URL}/#app`, name: "Doravo Core", alternateName: "DoravoCore",
  applicationCategory: "EducationalApplication", applicationSubCategory: "School management system", operatingSystem: "Web browser, Android 7.0 or newer (app), Windows 10 and 11 (app), iPhone, iPad and macOS (browser)",
  downloadUrl: [APP_DOWNLOADS[0].href, APP_DOWNLOADS[1].href], softwareVersion: APP_VERSION,
  description: DEFINITION, url: `${SITE_URL}/`, image: OG_IMAGE, publisher: { "@id": `${SITE_URL}/#org` },
  countriesSupported: "KE", inLanguage: "en",
  audience: { "@type": "EducationalAudience", educationalRole: ["administrator", "teacher", "student"] },
  featureList: FEATURE_INDEX.map((f) => `${f.name}: ${f.short}`).concat(CORE_ITEMS, ["Installable phone app for students and teachers that works offline", "Doravo Core app for Android and for Windows (installer and portable)"]),
});

export const faqJsonLd = (faqs) => ({
  "@type": "FAQPage",
  mainEntity: faqs.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
});

export const buildJsonLd = () => ({
  "@context": "https://schema.org",
  "@graph": [
    ORG(),
    { "@type": "WebSite", "@id": `${SITE_URL}/#website`, name: "Doravo Core", url: `${SITE_URL}/`, inLanguage: "en-KE", publisher: { "@id": `${SITE_URL}/#org` } },
    {
      "@type": "WebPage", "@id": `${SITE_URL}/#webpage`, url: `${SITE_URL}/`, name: TITLE, description: DESC, inLanguage: "en-KE",
      dateModified: LAST_UPDATED, abstract: PROOF_LINE, isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` },
      primaryImageOfPage: { "@type": "ImageObject", url: OG_IMAGE },
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["#answer-title", "#answer-def", "#app-title", "#app-def"] },
    },
    APP(),
    {
      "@type": "ItemList", name: "Doravo Core modules",
      itemListElement: FEATURE_INDEX.map((f, i) => ({ "@type": "ListItem", position: i + 1, name: f.name, url: `${SITE_URL}/features/${f.slug}` })),
    },
    {
      "@type": "HowTo", name: "How to get started with Doravo Core",
      step: HOW.map(([name, text], i) => ({ "@type": "HowToStep", position: i + 1, name, text })),
    },
    {
      "@type": "HowTo", name: "How to install the Doravo app on a phone",
      step: PHONE_APP.steps.map(([name, text], i) => ({ "@type": "HowToStep", position: i + 1, name, text })),
    },
    ...APP_DOWNLOADS.slice(0, 2).map((d) => ({
      "@type": "HowTo", name: `How to install ${d.title}`,
      step: d.steps.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
    })),
    faqJsonLd(FAQS),
  ],
});
