import { SITE } from "./site.js";
import { FEATURE_INDEX, PLANS, PLAN_NOTE, PROOF_LINE, SITE_URL, OG_IMAGE, LAST_UPDATED, ORG, APP, faqJsonLd } from "./landingContent.js";

/* =========================================================
   FEATURE PAGES (/features/<slug>) + PLANS PAGE (/plans)
   One object per page. Every claim maps to something the product does
   today (see LANDING-NOTES.md). The shape is read by FeaturePage.jsx,
   the prerender script (title, description, JSON-LD) and llms-full.txt.
     title/desc   <title> and meta description (keep desc under ~160 chars)
     h1, lede     page heading and opening paragraph
     question     the H2 an answer engine would match; answer = 1st sentence answers it
     facts        short key/value list beside the answer
     highlights   [title, text, icon]
     steps        how it works, in order
     faqs         page-specific questions (also FAQPage JSON-LD)
     preview      which illustrated preview to show (LandingPreviews)
     related      slugs of other feature pages
========================================================= */

const base = Object.fromEntries(FEATURE_INDEX.map((f) => [f.slug, f]));
const demo = `Message Doravo on WhatsApp at ${SITE.whatsappDisplay} or email ${SITE.email} for a walkthrough.`;

const PAGES = [
  {
    slug: "online-exams",
    title: "Online Exam System for Schools and Colleges in Kenya | Doravo Core",
    desc: "Run timed e-assessments and main exams online: one device per exam token, camera evidence, shared marking, optional AI marking and instant results. See a demo.",
    kicker: "Online exams",
    h1: "Online exams for schools, from setting to results.",
    lede: "Doravo Core lets teachers set timed e-assessments and main examinations, students sit them on one device each, and marking is shared out with live progress, so results reach the report card without retyping.",
    question: "How do online exams work in Doravo Core?",
    answer: "In Doravo Core, a teacher builds the paper and schedules it, each student opens it with an exam token that locks to one device, answers save as they work, and the paper closes when time runs out. Multiple-choice questions are marked automatically; written answers are shared out to teachers on a marking board, with optional AI suggestions the teacher accepts or changes.",
    facts: [["Module", "Examinations"], ["Question types", "Multiple choice (auto-marked) and written answers"], ["Who uses it", "Teachers, examinations officers, students"], ["Plan", "Standard and Premium (AI marking: Premium)"]],
    highlights: [
      ["Timed papers", "Each paper has a start time and duration; answers save as students work, so a dropped connection does not lose work.", "clock"],
      ["One device per token", "An exam token binds to the first device that opens it, so a second phone or laptop cannot sit the same paper.", "phoneLock"],
      ["Evidence for markers", "Camera photos taken during the exam, and screen captures where the student shares their screen, are kept for markers.", "camera"],
      ["Shared marking board", "Written answers are allocated across teachers, with live progress per marker and per paper.", "users"],
      ["AI-assisted marking", "Optional suggestions for written answers. The teacher always decides the final mark.", "sparkle"],
      ["Main examinations", "End-of-term exams with a timetable, candidate schedules, combined results and 16 ready-made reports.", "chart"],
    ],
    steps: [
      ["Set the paper", "Teachers write questions in their portal and schedule the paper for one or more classes."],
      ["Students sit it", "Students sign in, open the paper with their token and answer against the clock."],
      ["Mark together", "Multiple-choice is marked at once; written answers go to the marking board for teachers to share."],
      ["Publish results", "Marks go to each student's record, the exam reports and the report card."],
    ],
    faqs: [
      ["Can Doravo Core stop students sharing an exam login?", "Yes. Each exam token locks to the first device that opens it, so the same paper cannot be opened on a second device."],
      ["Does Doravo Core mark exams automatically?", "Multiple-choice questions are marked automatically. Written answers are marked by teachers on a shared marking board, with optional AI suggestions on the Premium plan."],
      ["What happens if the internet drops during an online exam?", "Answers are saved as the student works, so they are not lost. For rooms without reliable internet, the Secure Offline Exams add-on lets papers be sat with the internet off."],
      ["Can we run end-of-term main examinations?", "Yes. Main examinations have a timetable, candidate schedules, combined results across papers and 16 ready-made reports, from class rankings to grade distribution."],
    ],
    preview: "exam",
    related: ["offline-exams", "report-cards", "lms"],
  },
  {
    slug: "offline-exams",
    title: "Offline Exam Software: Sit Exams Without Internet | Doravo Core",
    desc: "Secure offline exams for Kenyan schools: download papers over school Wi-Fi, sit them with the internet off under an invigilator, then sync. Safe Exam Browser supported.",
    kicker: "Secure offline exams",
    h1: "Exams that keep going when the internet does not.",
    lede: "With Secure Offline Exams, papers are downloaded over the school Wi-Fi, sat with the internet switched off in a supervised room, and synced to Doravo Core after the last paper. It looks and works like the online exam page.",
    question: "How can students sit an exam without internet?",
    answer: "Students sit offline exams in Doravo Core by downloading the paper over the school Wi-Fi before the exam, switching the internet off, and typing the exam password only once the room is offline. Answers are stored in encrypted local storage on the device, the invigilator approves the start, and everything syncs back after the last paper.",
    facts: [["Module", "Examinations, Secure Offline Exams add-on"], ["Works with", "Single exams and main examination papers"], ["Supervision", "Invigilators assigned to rooms and students"], ["Plan", "Premium"]],
    highlights: [
      ["Download over school Wi-Fi", "Papers come down to the devices before the exam, so the room does not need internet while students write.", "save"],
      ["Password only once offline", "The exam password is typed after the download with the internet off, and it only works inside the exam window.", "lock"],
      ["Encrypted on the device", "Answers are kept in encrypted local storage until they are synced to the school's workspace.", "shield"],
      ["Invigilators and rooms", "The admin assigns students to an invigilator and a room; each invigilator sees only their own students.", "users"],
      ["Safe Exam Browser", "Safe Exam Browser settings such as the quit password and allowed sites are managed from the admin portal.", "phoneLock"],
      ["Devices that go online are flagged", "The exam room network flags any device that reaches the internet during the paper.", "fileCheck"],
    ],
    steps: [
      ["Assign rooms", "The examinations officer assigns students to invigilators and rooms."],
      ["Download papers", "Students download their papers over the school Wi-Fi before the exam."],
      ["Sit offline", "The internet is switched off, the invigilator approves the start and students type the exam password."],
      ["Sync results", "After the last paper the answers sync, and the screen stays until everything is uploaded."],
    ],
    faqs: [
      ["Do offline exams replace online exams in Doravo Core?", "No. Offline exams are optional. Online exams keep working as they are, and the school chooses offline mode for the papers where it is needed."],
      ["Is Safe Exam Browser supported?", "Yes. Safe Exam Browser settings, including the quit password, clock, reload button and allowed sites, are set from the e-assessment admin pages."],
      ["What stops a student from going online during an offline exam?", "The exam password only works inside the exam window, the invigilator must approve the start, and the exam room network flags any device that reaches the internet."],
      ["When do offline answers reach the teachers?", "Answers sync to the school's workspace after the last paper, and marking then continues as it does for online exams."],
    ],
    preview: "exam",
    related: ["online-exams", "report-cards", "attendance"],
  },
  {
    slug: "report-cards",
    title: "Report Card and Exam Results Software for Kenyan Schools | Doravo Core",
    desc: "Generate one-page A4 report cards, transcripts and 16 exam reports from your marks, with KNEC-style grading and results links sent by SMS or WhatsApp.",
    kicker: "Results & report cards",
    h1: "Report cards that build themselves from the marks.",
    lede: "Doravo Core turns marks into one-page A4 report cards, transcripts and ready-made exam reports, using your school's grading system, so the end of term is no longer a week of typing.",
    question: "How does Doravo Core produce report cards?",
    answer: "Doravo Core produces report cards directly from the marks entered or earned in exams: it applies the school's grading bands and remarks and lays each student's report out on a single A4 page ready to print or download. Students see the same report in their portal, and results links can be sent by SMS or WhatsApp.",
    facts: [["Module", "Core and Examinations"], ["Output", "A4 report cards, transcripts, PDF and spreadsheet reports"], ["Grading", "KNEC-style by default, fully editable"], ["Plan", "All plans (exam reports: Standard and Premium)"]],
    highlights: [
      ["One A4 page", "Every report card fits on a single A4 page, with the school's logo and colours.", "fileCheck"],
      ["Your grading system", "Distinction, Credit and Pass bands out of the box; change the bands, pass mark and remarks to match your school.", "award"],
      ["16 exam reports", "Summary, subject analysis, class ranking, grade distribution, question and topic analysis, missing marks and more.", "chart"],
      ["Transcripts", "Transcripts use the same grading as the student portal, so a printed copy never disagrees with the screen.", "pen"],
      ["Results by SMS or WhatsApp", "Send each student a private link to their results instead of printing slips.", "chat"],
      ["Export anything", "Tables in the admin portal can be downloaded as a PDF or spreadsheet.", "save"],
    ],
    steps: [
      ["Enter or collect marks", "Teachers enter marks, or they arrive from online and offline exams."],
      ["Check progress", "The missing-marks and marking-progress reports show what is still outstanding."],
      ["Generate", "Report cards, transcripts and exam reports are produced from the marks."],
      ["Share", "Print, download, or send results links to students by SMS or WhatsApp."],
    ],
    faqs: [
      ["Which exam reports does Doravo Core include?", "Sixteen: summary, subject analysis, class ranking, overall performance, subject results, student result, class results, grade distribution, question analysis, topic analysis, marking progress, timetable, candidate schedule, missing marks, class gender analysis and exam comparison."],
      ["Can we use our own grading system?", "Yes. Doravo Core starts with KNEC-style bands (Distinction, Credit, Pass) and the school can change the bands, pass mark, labels and remarks."],
      ["Can students see their report cards online?", "Yes. Students see their marks, results summary and report card in the student portal."],
      ["Can results be sent to students?", "Yes. Results links can be sent by SMS or WhatsApp, so each student opens their own results privately."],
    ],
    preview: "reports",
    related: ["online-exams", "offline-exams", "lms"],
  },
  {
    slug: "school-fees",
    title: "School Fees Management System with M-Pesa in Kenya | Doravo Core",
    desc: "Manage school fees with M-Pesa STK push and paybill, card and bank payments matched to each student, fee structures, invoices, receipts and statements. Request a demo.",
    kicker: "Fees & finance",
    h1: "School fees, collected and matched without the receipt book.",
    lede: "Doravo Core keeps fee structures, invoices, payments and balances in one place. Students pay by M-Pesa, card or bank, each payment is matched to the right student, and a receipt is issued once it is confirmed.",
    question: "How does Doravo Core manage school fees?",
    answer: "Doravo Core manages school fees by billing each student from the school's own fee structures, then matching every payment that arrives, by M-Pesa STK push, paybill with the admission number as the account, card through Pesapal or a bank notification, to that student's balance. Receipts are issued once a payment is confirmed, and every student has invoices and a statement.",
    facts: [["Module", "Fees & Finance"], ["M-Pesa", "STK push and paybill (C2B) on the school's own paybill or till"], ["Banks", "Equity (Jenga), KCB (Buni), Co-op Bank and others"], ["Plan", "All plans"]],
    highlights: [
      ["M-Pesa STK push", "Students enter their number in the portal, approve the PIN prompt, and the payment is confirmed by Safaricom.", "money"],
      ["Paybill with admission number", "Payments made from the M-Pesa menu are matched using the admission number as the account.", "check"],
      ["Cards and banks", "Visa and Mastercard through Pesapal, plus payment notifications from Equity, KCB and Co-op Bank.", "wallet"],
      ["Fee structures you can share", "Publish a fee structure per class and term, and send it as a link or PDF by SMS, WhatsApp or email.", "chat"],
      ["Invoices, receipts, balances", "Downloadable invoices, receipts issued after confirmation, a statement for every student, and billed, collected and outstanding totals by channel.", "fileCheck"],
      ["Fee locks", "Pause chosen features for overdue fees, or open course registration once a set share of fees is paid.", "lock"],
    ],
    steps: [
      ["Set fee structures", "Create the fee structure for each class and term and share it with families."],
      ["Students pay", "By M-Pesa STK push or paybill, card, or bank, from wherever they are."],
      ["Payments are matched", "Each confirmed payment is matched to the student and their balance updates."],
      ["Receipts and reports", "Receipts are issued, statements stay current and finance sees collections by channel."],
    ],
    faqs: [
      ["Does Doravo Core accept M-Pesa for school fees?", "Yes. It supports M-Pesa STK push from the student portal and paybill payments with the admission number as the account, on the school's own paybill or till."],
      ["Which banks work with Doravo Core?", "Doravo Core receives payment notifications from Equity Bank (Jenga), KCB (Buni) and Co-op Bank, and can be set up for any other bank that sends notifications."],
      ["Are receipts issued automatically?", "A receipt is issued once a payment is confirmed by M-Pesa, the card processor or the bank, and the student's statement updates."],
      ["Can parents see the fee structure before paying?", "Yes. Each fee structure has a shareable link and PDF that can be sent by SMS, WhatsApp or email."],
      ["Can unpaid fees pause features for a student?", "Yes, if the school switches it on. Chosen features such as results, exams or course registration pause while fees are overdue, course registration can open at a set share of fees paid, and a payment reopens them automatically."],
    ],
    preview: "fees",
    related: ["boarding", "report-cards", "attendance"],
  },
  {
    slug: "lms",
    title: "Learning Management System (LMS) for Kenyan Schools | Doravo Core",
    desc: "A school LMS inside your management system: courses, lessons, assignments, quizzes, gradebook, planner, announcements, offline use and a guardian view.",
    kicker: "Learning (LMS)",
    h1: "A learning platform that already knows your classes.",
    lede: "The Doravo Core LMS puts courses, lessons, assignments, quizzes and a gradebook next to your student records, so teachers do not rebuild class lists in a separate tool.",
    question: "What does the Doravo Core LMS include?",
    answer: "The Doravo Core LMS includes courses with lessons, assignments, quizzes, a gradebook, a student planner and announcements. Higher tiers add discussions and peer review, learning paths, competency tracking, analytics, offline use for students with patchy internet, certificates with a public verification check, and a read-only guardian view.",
    facts: [["Module", "Learning (LMS)"], ["Base tier", "Courses, assignments, quizzes, gradebook"], ["Standard tier", "Discussions, learning paths, competency, analytics"], ["Plan", "Standard (base) and Premium (standard tier with add-ons)"]],
    highlights: [
      ["Courses and lessons", "Teachers build courses from lessons and resources for the classes they already teach.", "book"],
      ["Assignments and quizzes", "Set work, collect submissions and run quizzes, with marks going to the gradebook.", "pen"],
      ["Gradebook", "One gradebook per course, filled from assignments and quizzes.", "chart"],
      ["Planner and announcements", "Students see what is due and the latest notices in one place.", "calendar"],
      ["Offline use", "Students can keep learning when their connection drops and sync later.", "wifiOff"],
      ["Guardian view", "A private read-only link lets a parent follow a student's learning without an account.", "users"],
    ],
    steps: [
      ["Create a course", "Teachers create a course for their class and add lessons."],
      ["Assign work", "Assignments and quizzes are set with due dates that appear in the student planner."],
      ["Mark and give feedback", "Submissions are marked and the gradebook fills itself."],
      ["Track progress", "Analytics and competency tracking show who needs help."],
    ],
    faqs: [
      ["Is the Doravo Core LMS a separate system?", "No. It is a module of Doravo Core, so courses use the same students, teachers and classes as the rest of the school."],
      ["Can students use the LMS offline?", "Yes, with the offline use add-on. Students can keep working when the connection drops and their work syncs when they are back online."],
      ["Can parents see LMS progress?", "Yes, with the guardian view add-on. A parent receives a private read-only link to follow a student's learning."],
      ["Does the LMS issue certificates?", "Yes. Course certificates carry a code that anyone can check on a public verification page."],
    ],
    preview: "dashboard",
    related: ["online-exams", "report-cards", "attendance"],
  },
  {
    slug: "attendance",
    title: "School Attendance System with QR Check-in | Doravo Core",
    desc: "Take class attendance with registers or QR check-in and a rotating 4-digit passcode, with an optional location check and ready attendance reports.",
    kicker: "Attendance",
    h1: "Attendance in seconds, with a QR code and a passcode.",
    lede: "Teachers keep class registers in Doravo Core, or let students check themselves in by scanning a QR code with a rotating passcode. Every mark rolls up into attendance reports for the teacher, the student and the office.",
    question: "How does QR attendance work in Doravo Core?",
    answer: "With QR attendance in Doravo Core, the teacher shows a QR code with a 4-digit passcode that keeps changing, and students check in from their own portal. A location check can be switched on so check-ins only count from school; when it is off, the rotating passcode stops a code being shared from outside the room.",
    facts: [["Module", "Attendance"], ["Methods", "Class register, QR code with rotating passcode"], ["Location check", "Optional, set by the school"], ["Plan", "All plans"]],
    highlights: [
      ["Class registers", "Teachers take the register by class or subject from their portal.", "clipboard"],
      ["QR check-in", "Students scan the code shown in class and check in from their own portal.", "phoneLock"],
      ["Rotating passcode", "A 4-digit passcode changes as the session runs, so a photo of the code goes stale.", "clock"],
      ["Optional location", "Switch on a location check when you want check-ins to count only on campus.", "home"],
      ["Reports for everyone", "Teachers, students and administrators each see attendance reports for their scope.", "chart"],
      ["Exports", "Download attendance as a PDF or spreadsheet for meetings and returns.", "save"],
    ],
    steps: [
      ["Open a session", "The teacher opens a check-in for the lesson or uses the class register."],
      ["Students check in", "Students scan the QR code and enter the current passcode."],
      ["Save the record", "Check-ins are saved to the class attendance record."],
      ["Review reports", "Attendance rolls up by student, class and term."],
    ],
    faqs: [
      ["Do students need an app to check in?", "No. Students check in from the Doravo Core student portal in their phone's browser."],
      ["Is location tracking required?", "No. The location check is optional. When it is off, the rotating 4-digit passcode keeps check-ins to the people in the room."],
      ["Can teachers still use a normal register?", "Yes. Class registers work alongside QR check-in."],
      ["Who can see attendance reports?", "Teachers see their classes, students see their own record and administrators see the whole school."],
    ],
    preview: "attendance",
    related: ["boarding", "lms", "school-fees"],
  },
  {
    slug: "boarding",
    title: "Boarding School Management: Leave-out, Gate and Meals | Doravo Core",
    desc: "Manage boarding operations: leave-out requests and approvals, gate passes scanned out and back in, single-use meal codes and kitchen records, in one system.",
    kicker: "Boarding & welfare",
    h1: "Boarding operations, recorded from the gate to the dining hall.",
    lede: "Doravo Core records who left, when they came back and who was served, alongside each student's academic record, so the gate book and meal list are no longer separate.",
    question: "How does Doravo Core manage boarding schools?",
    answer: "Doravo Core manages boarding by handling leave-out requests from the student portal through approval, issuing a gate pass code that is scanned once on the way out and again on return, and issuing single-use daily meal codes that the kitchen verifies against each student's meal card balance.",
    facts: [["Module", "Boarding & Welfare"], ["Leave types", "Short stay, long stay and emergency"], ["Gate", "Exit and return times recorded per pass"], ["Plan", "Standard and Premium"]],
    highlights: [
      ["Leave-out requests", "Students request short-stay, long-stay or emergency leave; staff approve or decline.", "clipboard"],
      ["Gate passes", "The first scan records the exit time, the second scan records the return and closes the pass.", "lock"],
      ["Meal codes", "Each day's meal code works once and reduces the student's meal card balance.", "check"],
      ["Kitchen records", "Kitchen staff verify codes and see each student's remaining meal card balance.", "home"],
      ["Linked to the student", "Movement and meals sit next to the student's record, not in a separate book.", "user"],
      ["A clear trail", "Every gate scan and meal code is logged with the time and the staff member who verified it.", "chart"],
    ],
    steps: [
      ["Request", "The student requests leave from the portal."],
      ["Approve", "Boarding staff approve, and a gate pass code is issued."],
      ["Scan out and in", "The gate scans the code on exit and again on return."],
      ["Serve meals", "The kitchen verifies each day's single-use meal code."],
    ],
    faqs: [
      ["Can a gate pass be reused?", "No. A gate pass records the exit on the first scan and the return on the second, and a closed pass is rejected."],
      ["How do meal codes work?", "Each student gets a daily meal code that can be used once. Verifying it marks it used and reduces the student's meal card balance."],
      ["What leave types are supported?", "Short stay, long stay and emergency leave, each with its own default duration."],
      ["Who can approve leave-out?", "Administrators and the staff they grant the leave-out page to."],
    ],
    preview: "admin",
    related: ["attendance", "school-fees", "student-elections"],
  },
  {
    slug: "student-elections",
    title: "Online Student Council Elections and Voting System | Doravo Core",
    desc: "Run student council elections online: posts, candidate applications and approvals, voter conditions, live turnout and published results in Doravo Core.",
    kicker: "Student elections",
    h1: "Student council elections, run online from start to finish.",
    lede: "The Voting module in Doravo Core takes a school election from applications to published results, with voter conditions and a live view of turnout, and no paper ballots to count.",
    question: "How do online student elections work in Doravo Core?",
    answer: "Online student elections in Doravo Core run in stages: the election officer sets up posts and parties, opens candidate applications and approves candidates, generates ballots, opens voting for eligible students in their portal, watches turnout live, closes voting and publishes the results.",
    facts: [["Module", "Voting"], ["Stages", "Applications, ballots, voting, results"], ["Controls", "Voter conditions and a blacklist"], ["Plan", "Standard and Premium"]],
    highlights: [
      ["Posts and parties", "Set up the positions and any parties or slates for the election.", "board"],
      ["Candidate applications", "Students apply in the portal; officers approve or decline each application.", "pen"],
      ["Voter conditions", "Decide who may vote, and exclude anyone on the blacklist.", "shield"],
      ["Voting in the portal", "Eligible students vote once, from their own signed-in portal.", "vote"],
      ["Live turnout", "Officers follow turnout while voting is open.", "chart"],
      ["Published results", "Results are counted automatically and published when the officer is ready.", "award"],
    ],
    steps: [
      ["Set up", "Create the election, posts and parties."],
      ["Apply", "Open applications and approve the candidates."],
      ["Vote", "Generate ballots and open voting for eligible students."],
      ["Publish", "Close voting and publish the results."],
    ],
    faqs: [
      ["Can a student vote twice?", "No. Each eligible student votes once, from their own signed-in portal."],
      ["Can we restrict who may vote?", "Yes. Voter conditions decide who is eligible, and a blacklist excludes specific students."],
      ["Are results counted automatically?", "Yes. Votes are counted by the system and published when the election officer chooses."],
      ["Can candidates apply online?", "Yes. Students submit applications in the portal, and officers approve or decline them before ballots are generated."],
    ],
    preview: "students",
    related: ["boarding", "attendance", "lms"],
  },
  {
    slug: "timetabling",
    title: "School Timetable Generator and Course Registration | Doravo Core",
    desc: "Generate a clash-free school timetable, run online course registration for colleges and schedule exams. Every teacher and student sees their own timetable.",
    kicker: "Timetabling",
    h1: "Timetables without clashes, and course registration online.",
    lede: "Doravo Core's Timetabling module builds the class timetable from your week, teachers and lessons, runs the semester course bulletin where students register for units, and schedules the paper exam timetable, so everyone sees their own timetable in their portal.",
    question: "How does Doravo Core make a school timetable?",
    answer: "Doravo Core makes a school timetable by taking the school week, the classes, rooms, teachers and the lessons each class needs, then placing every lesson so that no teacher, class or room is booked twice, keeping double lessons together and difficult subjects early in the day. The timetabler can move or lock lessons by hand, compare versions and publish, after which each teacher and student sees their own timetable.",
    facts: [["Module", "Timetabling"], ["Modes", "Fixed class timetable, course registration, or both"], ["Who uses it", "Deputy principals, registrars, examinations officers, teachers, students"], ["Plan", "Standard and Premium"]],
    highlights: [
      ["Timetable generator", "Days, periods and breaks, then classes, rooms, teachers and lessons; every lesson is placed without clashes.", "clock"],
      ["Double lessons and limits", "Doubles stay together and never run across a break; teacher days off, gaps and lessons per day are respected.", "calendar"],
      ["Edit by hand", "Move, swap or lock a lesson with an instant clash check, keep versions and publish when ready.", "pen"],
      ["Course bulletin", "Colleges and TVETs list the units offered each semester with times, rooms, lecturers and capacity.", "book"],
      ["Online registration", "Students register from their portal and see clashes and full classes before they choose.", "users"],
      ["Exam timetable", "Papers scheduled so no student sits two at once, with rooms and invigilators allocated.", "fileCheck"],
    ],
    steps: [
      ["Describe the week", "Set days, periods and breaks, then add classes, rooms, teachers and subjects."],
      ["Add the lessons", "For each class, the subject, teacher, room and lessons per week, including doubles."],
      ["Generate and adjust", "Generate, check the few lessons that need a decision, move or lock by hand."],
      ["Publish", "Teachers and students see their own timetable; colleges open course registration."],
    ],
    faqs: [
      ["Can teachers have days when they do not teach?", "Yes. Mark the periods a teacher is unavailable, and set the most lessons a day and the most free gaps a teacher should have."],
      ["What happens if not every lesson fits?", "The generator places what it can, lists the lessons left over and why, and can relax rules one step at a time, such as allowing a subject twice a day, for you to approve."],
      ["Can unpaid fees stop course registration?", "Yes, if the school switches it on in Fees. Registration can be paused for overdue fees or opened once a set share of fees is paid, and dropping a course is never blocked."],
      ["Do teachers and students see their own timetable?", "Yes. Once published, each teacher sees their lessons and each student sees their class timetable or, in colleges, the units they registered for."],
    ],
    preview: "timetable",
    related: ["online-exams", "school-fees", "attendance"],
  },
  {
    slug: "practicum",
    title: "Teaching Practice (Practicum) Management for TTCs | Doravo Core",
    desc: "Manage teaching practice for teacher training colleges: regions, placement schools, supervisor allocation, assessments and session reports in Doravo Core.",
    kicker: "Practicum",
    h1: "Teaching practice, organised for teacher training colleges.",
    lede: "Doravo Core's Practicum module keeps regions, placement schools, trainees and supervisors in one place, allocates supervisors to trainees and collects their assessments, so the TP office is not run from spreadsheets.",
    question: "How does Doravo Core manage teaching practice?",
    answer: "Doravo Core manages teaching practice by recording regions and placement schools, placing trainees, allocating supervisors to trainees automatically or by hand for each practicum session, and letting each supervisor score only their own trainees. Session reports bring the assessments together for the college.",
    facts: [["Module", "Practicum"], ["Built for", "Teacher training colleges and attachment programmes"], ["Allocation", "Automatic or manual, per session"], ["Plan", "Premium"]],
    highlights: [
      ["Regions and schools", "Keep the list of regions and placement schools up to date.", "building"],
      ["Trainee placement", "Place trainees in schools, one by one or in bulk.", "users"],
      ["Supervisor allocation", "Allocate supervisors to trainees automatically for a session, then adjust by hand.", "clipboard"],
      ["Own trainees only", "Each supervisor sees and scores only the trainees allocated to them.", "lock"],
      ["Assessments", "Supervisors record assessments against each trainee's placement.", "pen"],
      ["Session reports", "Bring every assessment for a session together in one report.", "chart"],
    ],
    steps: [
      ["Prepare", "Add regions, placement schools and supervisors."],
      ["Place trainees", "Place trainees and open a practicum session."],
      ["Allocate", "Auto-allocate supervisors, then deploy."],
      ["Assess and report", "Supervisors score their trainees and the college reviews the session report."],
    ],
    faqs: [
      ["Who is the Practicum module for?", "Teacher training colleges and any institution that places students on teaching practice or attachment."],
      ["Can supervisors be allocated automatically?", "Yes. Supervisors can be allocated to trainees automatically for a session and then adjusted by hand."],
      ["Can supervisors see other supervisors' trainees?", "No. Each supervisor sees and scores only the trainees allocated to them."],
      ["Has the Practicum module been used by colleges?", PROOF_LINE],
    ],
    preview: "students",
    related: ["report-cards", "online-exams", "lms"],
  },
  {
    slug: "live-classes",
    title: "Live Online Classes for Schools and Teachers in Kenya | Doravo Core",
    desc: "Teach live online classes with screen sharing, a shared whiteboard, notes shown page by page, polls, hand raising and automatic attendance. Schools teach their own students; teachers sell classes to the public with M-Pesa.",
    kicker: "Live Classes",
    h1: "Live online classes that work on Kenyan internet.",
    lede: "Doravo Live Classes lets a teacher open a classroom, share notes, show their screen and teach live while students watch, chat, raise hands and answer polls. Notes and the whiteboard are drawn on each student's own device instead of being sent as video, so lessons stay sharp on a weak connection and use far fewer bundles.",
    question: "How do live classes work in Doravo Core?",
    answer: "A teacher creates a classroom, adds notes and schedules lessons. When the lesson starts, students join from the browser or the Doravo app. The teacher's camera, voice and screen go through a fast relay to every student in real time, while notes, the whiteboard, chat and polls travel as tiny messages. Attendance is taken automatically. Schools that buy the module teach their own students free; verified teachers can also sell public classes at their own price and Doravo pays them 80% of every payment.",
    facts: [["Module", "Live Classes (sold separately)"], ["For", "Schools, colleges and independent teachers"], ["Payments", "M-Pesa, teacher keeps 80%"], ["Recording", "Not recorded; the recap keeps the board, chat and polls"]],
    highlights: [
      ["Screen and camera", "Share a screen, a window or a tab, with the teacher's camera in a corner.", "monitor"],
      ["Notes page by page", "Present PDF or picture notes and write on them; students can download them if you allow it.", "fileCheck"],
      ["Shared whiteboard", "Unlimited boards; invite students to draw and solve on the board.", "pen"],
      ["Hands, polls and quizzes", "Students raise hands, ask questions, react and answer polls with the right answer revealed.", "chart"],
      ["Data saver", "One tap turns off cameras for students on weak connections or small bundles.", "wifiOff"],
      ["Automatic attendance", "Minutes present for every student, with reports for the school office.", "calendar"],
    ],
    steps: [
      ["Create a classroom", "Choose the classes or students who may join, or set a price for a public class."],
      ["Add notes and lessons", "Upload notes and schedule lessons once or every week. Students are notified."],
      ["Teach live", "Start the lesson, share your screen, notes or the board, and let students speak when they raise a hand."],
      ["Recap and attendance", "When you end the lesson, the board pages, chat and poll results are saved and attendance is ready."],
    ],
    faqs: [
      ["Is Live Classes included in our plan?", "Live Classes is a separate module. A school that buys it lets every teacher teach their own students free of charge."],
      ["Can a teacher sell classes to the public?", "Yes. A verified Doravo teacher sets their own price (one payment, monthly or per lesson). Learners pay by M-Pesa and the teacher receives 80%, paid monthly."],
      ["Are lessons recorded?", "No. Video is sent live and never stored. Only the notes, attendance and the lesson recap (board pages, chat and poll results) are kept."],
      ["Does it work on a phone?", "Yes. Students join from a phone browser or the Doravo app. Data saver keeps the sound, notes and board smooth on a weak connection."],
    ],
    preview: "lms",
    related: ["lms", "online-exams", "attendance"],
  },
];

export const FEATURE_PAGES = PAGES.map((p) => ({ ...base[p.slug], ...p, path: `/features/${p.slug}` }));
export const getFeature = (slug) => FEATURE_PAGES.find((p) => p.slug === slug) || null;

export const PLANS_PAGE = {
  slug: "plans",
  path: "/plans",
  name: "Plans",
  title: "Doravo Core Plans: Basic, Standard and Premium | School Management Pricing",
  desc: "Compare Doravo Core plans for Kenyan schools: Basic, Standard and Premium, with the modules and SMS allowance in each. Ask for a quote on WhatsApp.",
  kicker: "Plans",
  h1: "Choose the modules your school needs.",
  lede: "Doravo Core comes in three plans. Start with records, attendance and fees, add exams and learning, or take everything including offline exams and AI marking.",
  question: "What plans does Doravo Core offer?",
  answer: `Doravo Core offers three plans: Basic (core records and report cards, attendance and fees), Standard (adds online exams, the LMS, boarding, student elections and the website editor) and Premium (adds AI marking, secure offline exams, practicum and the full LMS). ${PLAN_NOTE}`,
  plans: PLANS,
  faqs: [
    ["How much does Doravo Core cost?", "Prices depend on the school and the plan or modules chosen. Message Doravo on WhatsApp for a quote."],
    ["Can we add a single module instead of a whole plan?", "Yes. Modules can be switched on one at a time, for example adding Secure Offline Exams to a Standard school."],
    ["What happens if we use more SMS than the plan includes?", "Each plan includes a monthly SMS allowance. Talk to us about your school's expected volume when you ask for a quote."],
    ["Is there a demo before we pay?", demo],
  ],
};

/* JSON-LD for a feature page or the plans page: organisation, the app, the page with its
   breadcrumb, its how-it-works steps and its FAQ (all visible on the page). */
export const buildPageJsonLd = (p) => {
  const url = `${SITE_URL}${p.path}`;
  const graph = [
    ORG(),
    APP(),
    {
      "@type": "WebPage", "@id": `${url}#webpage`, url, name: p.title, description: p.desc, inLanguage: "en-KE",
      dateModified: LAST_UPDATED, isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` },
      primaryImageOfPage: { "@type": "ImageObject", url: OG_IMAGE }, breadcrumb: { "@id": `${url}#breadcrumb` },
      speakable: { "@type": "SpeakableSpecification", cssSelector: ["#answer-title", "#answer-def"] },
    },
    {
      "@type": "BreadcrumbList", "@id": `${url}#breadcrumb`,
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: p.name, item: url },
      ],
    },
  ];
  if (p.steps) graph.push({ "@type": "HowTo", name: p.question, step: p.steps.map(([name, text], i) => ({ "@type": "HowToStep", position: i + 1, name, text })) });
  if (p.plans) graph.push({ "@type": "ItemList", name: "Doravo Core plans", itemListElement: p.plans.map((x, i) => ({ "@type": "ListItem", position: i + 1, name: x.name, description: `${x.tagline} ${x.includes.join("; ")}. ${x.sms}.` })) });
  graph.push(faqJsonLd([[p.question, p.answer], ...p.faqs]));
  return { "@context": "https://schema.org", "@graph": graph };
};
