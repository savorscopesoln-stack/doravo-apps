/* =========================================================
   routePrefetch — get a page ready BEFORE the user opens it.

   For each route we know two things:
     chunks  the lazy page component(s) → .preload() downloads their JavaScript
     data    the GET requests that page makes when it mounts → fired now, so the answer
             is already in apiCache when the page asks (see utils/apiCache.js)

   The `data` lists MUST mirror what the page itself requests (same url + same params),
   otherwise the page's own request will not find the warmed entry. If a page's mount
   request changes, update its line here. A mismatch is harmless (it just costs one extra
   request) — it can never show wrong data.

   Triggers (see components/PrefetchManager.jsx and DashboardKit's onIntent):
     • hover / keyboard focus / touch on a link or sidebar item
     • right after login, for the user's home screen
     • browser idle time, for the pages this role opens most
========================================================= */
import * as P from "../lazyPages";
import { prefetchGet } from "../api";
import { isNever } from "./apiCache";
import { getDefaultRoute } from "../permissions";

const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "{}") || {}; } catch { return {}; } };
const hasToken = () => { try { return !!localStorage.getItem("token"); } catch { return false; } };
// short fingerprint of the token (memory only), so per-login state never keeps the token itself
const tokenTag = () => { try { const t = localStorage.getItem("token") || ""; let h = 0; for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return `${t.length}.${h}`; } catch { return "-"; } };

/* Respect data-saver and very slow connections. */
const constrained = () => {
  try {
    const c = navigator.connection;
    return !!c && (c.saveData === true || /(^|-)2g$/.test(String(c.effectiveType || "")));
  } catch { return false; }
};

const recordsOf = (type) => ["/records", { params: { type, page: 1, limit: 500 } }];

/* [pattern, chunks, data()] — pattern may contain :params. Matched on the lower-cased path. */
const TABLE = [
  /* ---- admin portal ---- */
  ["/dashboard", [P.Dashboard], () => [["/tenant/modules"], ["/stats"], ["/graduations"], ["/records/tables"]]],
  ["/students", [P.Students], () => [recordsOf("students")]],
  ["/teachers", [P.Teachers], () => [recordsOf("teachers")]],
  ["/users", [P.Users], () => [["/users"]]],
  ["/reports", [P.Reports], () => [["/assessments"], ["/students"], ["/subjects"]]],
  ["/progress-reports", [P.ProgressReports], () => [["/student-classes"]]],
  ["/competencies", [P.CompetencyRatings]],
  ["/cbet-marks", [P.CbetMarkSheet], () => [["/student-classes"], ["/subjects"]]],
  ["/registration", [P.RegistrationPage]],
  ["/admissions", [P.Admissions]],
  ["/marks", [P.MarksEntry]],
  ["/graduation", [P.Graduation]],
  ["/practicum", [P.Practicum]],
  ["/timetable", [P.TimetableGenerator]],
  ["/course-bulletin", [P.CourseBulletin]],
  ["/exam-timetable", [P.ExamTimetable]],
  ["/curriculum-setup", [P.CurriculumSetup]],
  ["/leave-out", [P.LeaveOut]],
  ["/meals", [P.Meals]],
  ["/attendance-report", [P.AttendanceReport]],
  ["/e-assessments", [P.AdminEAssessments]],
  ["/admin-e-assessments", [P.AdminEAssessments]],
  ["/main-exams", [P.MainExaminations]],
  ["/main-exams/:id", [P.MainExaminationDashboard]],
  ["/notifications", [P.AdminNotifications]],
  ["/notification-settings", [P.AdminNotificationSettings]],
  ["/portal-pages", [P.PortalPages]],
  ["/offline-school", [P.OfflineSchool]],
  ["/guides", [P.Guides]],
  ["/password-reset", [P.AdminPasswordReset]],
  ["/profile-change-requests", [P.ProfileChangeRequests]],
  ["/student-council", [P.StudentCouncil]],
  ["/school-settings", [P.SchoolSettings]],
  ["/website", [P.Website]],
  ["/wallet", [P.InstitutionWallet]],
  ["/exam-room", [P.ExamRoom]],
  ["/invigilation", [P.Invigilation]],
  ["/fees", [P.Fees]],
  ["/finance", [P.FinanceDashboard]],
  ["/lms", [P.LmsAdmin]],
  ["/gate", [P.GatePage]],
  ["/kitchen", [P.KitchenPage]],
  ["/profile", [P.AccountSecurity]],

  /* ---- teacher portal ---- */
  ["/teacher", [P.TeacherDashboard], () => [["/assessments"], ["/subjects"], ["/students"]]],
  ["/teacher/dashboard", [P.TeacherDashboard], () => [["/assessments"], ["/subjects"], ["/students"]]],
  ["/teacher/students", [P.TeacherStudents], () => [["/students"]]],
  ["/teacher/marks", [P.MarksEntry]],
  ["/teacher/assessments", [P.TeacherAssessments]],
  ["/teacher/reports", [P.TeacherReports]],
  ["/teacher/competencies", [P.CompetencyRatings]],
  ["/teacher/cbet-marks", [P.CbetMarkSheet]],
  ["/teacher/e-assessments", [P.TeacherEAssessments]],
  ["/teacher/attendance", [P.TeacherAttendance]],
  ["/teacher/practicum", [P.TeacherPracticum]],
  ["/teacher/timetable", [P.TeacherTimetable]],
  ["/teacher/profile", [P.TeacherProfile]],
  ["/teacher/guides", [P.Guides]],
  ["/teacher/notifications", [P.TeacherNotifications]],
  ["/teacher/marking-leaderboard", [P.TeacherMarkingLeaderboard]],
  ["/teacher/exam-room", [P.ExamRoom]],
  ["/teacher/courses", [P.TeacherCourses]],
  ["/teacher/department", [P.LmsDepartment]],
  ["/teacher/e-assessments/:id/questions", [P.AddQuestions]],
  ["/teacher/e-assessments/:id/submissions", [P.TeacherSubmissions]],
  ["/teacher/e-assessments/marking/:id", [P.Marking]],

  /* ---- student portal ---- */
  ["/student", [P.StudentDashboard], (u) => studentDash(u)],
  ["/student/dashboard", [P.StudentDashboard], (u) => studentDash(u)],
  ["/student/marks", [P.StudentMarks]],
  ["/student/report", [P.StudentReport]],
  ["/student/e-assessments", [P.StudentEAssessments]],
  ["/student/results", [P.StudentResults]],
  ["/student/profile", [P.StudentProfile]],
  ["/student/guides", [P.Guides]],
  ["/student/fees", [P.StudentFees]],
  ["/student/notifications", [P.StudentNotifications]],
  ["/student/leave", [P.StudentLeaveOut]],
  ["/student/meals", [P.StudentMealCard]],
  ["/student/council", [P.StudentCouncilPortal]],
  ["/student/timetable", [P.StudentMainExamTimetable]],
  ["/student/my-timetable", [P.StudentTimetable]],
  ["/student/course-registration", [P.CourseRegistration]],
  ["/student/learning", [P.StudentLearning]],
  ["/student/planner", [P.StudentPlanner]],
  ["/student/announcements", [P.StudentAnnouncements]],
  ["/student/courses", [P.StudentCourses]],
  ["/student/courses/:id/learn", [P.CoursePlayer]],
  ["/student/e-assessments/:id/result", [P.StudentMarkedPaper]],
];

/* Mirrors StudentDashboard's own mount requests (studentId = user.id). */
function studentDash(u) {
  const studentId = u && u.id;
  if (!studentId) return [];
  return [
    ["/student/marks", { params: { studentId } }],
    ["/subjects"],
    ["/leave-outs/student", { params: { studentId } }],
    [`/meals/my/${studentId}`],
    ["/student/main-exams/dashboard"],
  ];
}

const compiled = TABLE.map(([pattern, chunks, data]) => ({
  re: new RegExp("^" + pattern.replace(/:[^/]+/g, "[^/]+") + "$"),
  chunks,
  data,
}));

const cleanPath = (p) => {
  let s = String(p || "").split("#")[0].split("?")[0].trim().toLowerCase();
  if (/^https?:\/\//.test(s)) { try { s = new URL(s).pathname.toLowerCase(); } catch { return ""; } }
  if (s.length > 1) s = s.replace(/\/+$/, "");
  return s;
};

const lastData = new Map(); // path -> time (avoid refiring the same page's requests on every hover)
const DATA_COOLDOWN_MS = 15000;

/* Warm one route. `data:false` = JavaScript only. Never throws. */
export function prefetchRoute(path, { data = true } = {}) {
  try {
    const p = cleanPath(path);
    if (!p) return;
    const hit = compiled.find((r) => r.re.test(p));
    if (!hit) return;
    // a page missing from lazyPages (renamed/removed) must not stop the data prefetch below
    hit.chunks.forEach((c) => c && typeof c.preload === "function" && c.preload());
    if (!data || !hit.data || !hasToken()) return;
    const t = Date.now();
    const k = `${tokenTag()}|${p}`; // per login: the next person on this device still gets warmed pages
    if (t - (lastData.get(k) || 0) < DATA_COOLDOWN_MS) return;
    lastData.set(k, t);
    for (const [url, cfg] of hit.data(readUser())) {
      if (!isNever(url)) prefetchGet(url, cfg || {});
    }
  } catch { /* prefetch must never break the app */ }
}

/* ---- idle prefetch (after login / on app start) ---- */

/* JavaScript only (data:false), one page per idle slot, so it costs the server nothing. Pages a user may not
   open are harmless: only their code is downloaded, and the app files cache (lms-sw.js) keeps it for next time. */
const ADMIN_NEXT = ["/students", "/teachers", "/reports", "/e-assessments", "/users", "/registration",
  "/main-exams", "/fees", "/attendance-report", "/invigilation", "/exam-room", "/school-settings", "/notifications"];
const TEACHER_NEXT = ["/teacher/students", "/teacher/marks", "/teacher/assessments", "/teacher/reports", "/teacher/e-assessments",
  "/teacher/attendance", "/teacher/marking-leaderboard", "/teacher/exam-room", "/teacher/profile", "/teacher/notifications",
  "/teacher/timetable"]; // update 8: the installed app opens the timetable offline, so its code must be cached too
const STUDENT_NEXT = ["/student/marks", "/student/report", "/student/e-assessments", "/student/results", "/student/profile",
  "/student/fees", "/student/timetable", "/student/notifications",
  "/student/my-timetable", "/student/leave", "/student/meals"]; // update 8: screens the installed app opens offline
/* Student learning pages: also pulled in idle time so the offline service worker (lms-sw.js)
   has every chunk cached for a learner who goes offline. */
const STUDENT_LMS = ["/student/learning", "/student/planner", "/student/announcements", "/student/courses"];

const idle = (fn, timeout = 4000) =>
  typeof window !== "undefined" && "requestIdleCallback" in window
    ? window.requestIdleCallback(fn, { timeout })
    : setTimeout(fn, 1200);

let idleForToken = null;

export function prefetchAfterLogin() {
  try {
    if (!hasToken()) return;
    const token = localStorage.getItem("token");
    if (idleForToken === token) return;
    idleForToken = token;

    const user = readUser();
    const role = String(user.role || "").toLowerCase();
    const isStudent = role === "student";
    const isTeacher = role === "teacher";
    // update 37: warm the page this role really lands on (same rule as Login.jsx). Finance and
    // sub-admin accounts used to warm the admin "/dashboard" and got 403s from admin-only APIs.
    const home = isStudent ? "/student" : isTeacher ? "/teacher" : role === "finance" ? "/finance" : getDefaultRoute(user);

    // 1) now: the home screen's code + data, plus the small reference lists every screen asks for
    prefetchRoute(home);
    prefetchGet("/school-settings");
    if (isStudent || isTeacher) prefetchGet(`/portal-pages/${role}`);
    else { prefetchGet("/tenant/pages"); prefetchGet("/tenant/modules"); }
    prefetchGet("/e-assessments/grading-system");

    if (constrained()) return;

    // 2) idle: JavaScript only for the pages this role opens next, one at a time
    const next = isStudent ? [...STUDENT_NEXT, ...STUDENT_LMS] : isTeacher ? TEACHER_NEXT : ADMIN_NEXT;
    next.forEach((path, i) => setTimeout(() => idle(() => prefetchRoute(path, { data: false })), 700 * (i + 1)));
  } catch { /* ignore */ }
}
