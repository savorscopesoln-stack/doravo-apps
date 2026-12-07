import {
  LayoutDashboard, Users, UserRound, MonitorCheck, FolderOpen, DoorOpen, FlaskConical,
  CalendarCheck, Settings, Vote, Receipt, BookOpen, Globe, BarChart3, Wallet, Utensils, PenSquare, CalendarClock, LifeBuoy, NotebookPen, ShoppingBag, Radio,
} from "lucide-react";

/* =========================================================================
   MODULE HUBS  (decision M8: one menu entry per module, its pages become tabs)

   Every portal menu is built from this file:
     - the sidebar shows one entry per hub; a hub with one page opens it, a hub with several pages opens the
       list of its pages under the entry (AppShell in components/dashboard/DashboardKit.jsx, hooks/useHubShell.js)
     - the admin sidebar is on every admin page (components/dashboard/AdminLayout.jsx)
   A tab is hidden when the user may not open it (permissions / Portal Pages) or when its module is not in the
   school's plan (GET /tenant/pages -> unlicensed). A hub with no visible tab disappears.
   Routes did NOT change, so every old link and bookmark still works.

   module: the licensed module the hub belongs to (backend utils/moduleRegistry.js); "core" = always included.
   Admin tabs: page = permission key (utils/pages.js), fullAdmin = admin / module_admin only,
     anyStaff = every admin-portal account (page is then only used for the Finance / plan locks).
   module (on a tab) = also hide the tab when that module is switched off; for tabs with no page key (Guides).
     alsoPage = a second permission key that also shows the tab (either one is enough).
   Student / teacher tabs: path = the portal route (also the Portal Pages key).
========================================================================= */

export const ADMIN_HUBS = [
  { group: "Overview", hubs: [
    { id: "dashboard", label: "Dashboard", Icon: LayoutDashboard, module: "core", tabs: [
      { label: "Dashboard", page: "Dashboard", route: "/dashboard" },
    ] },
  ] },
  { group: "People", hubs: [
    { id: "students", label: "Students", Icon: Users, module: "core", tabs: [
      { label: "Students", page: "Students", route: "/students" },
      { label: "Registration", page: "Registration", route: "/registration" },
      { label: "Admissions", page: "Registration", route: "/admissions" },
      { label: "Profile changes", page: "Profile Change Requests", route: "/profile-change-requests" },
      { label: "Graduation", page: "Graduation", route: "/graduation" },
    ] },
    { id: "staff", label: "Staff & Users", Icon: UserRound, module: "core", tabs: [
      { label: "Teachers", page: "Teachers", route: "/teachers" },
      { label: "Ranks", page: "Teachers", alsoPage: "Students", route: "/ranks" },
      { label: "Users", page: "Users", route: "/users" },
      { label: "Password reset", page: "Password Reset", route: "/password-reset" },
    ] },
  ] },
  { group: "Modules", hubs: [
    { id: "academics", label: "Academics", Icon: FolderOpen, module: "core", tabs: [
      { label: "Reports", page: "Reports", route: "/reports" },
      { label: "Report centre", page: "Reports", route: "/report-centre" },
      { label: "Progress reports", page: "Reports", route: "/progress-reports" },
      { label: "Issued documents", page: "Reports", route: "/issued-documents", fullAdmin: true }, // update 19: admin / module admin only
      // needs: shown only for institution types that use it (utils/institutionProfile.js profileAllowsTab).
      { label: "Competencies & values", page: "Reports", route: "/competencies", needs: "competencies" },
      { label: "CBET mark sheet", page: "Reports", route: "/cbet-marks", needs: "cbet" },
      // update 27: schemes of work, lesson plans and records of work (review queue, submission report, library)
      { label: "Professional documents", page: "Professional Documents", route: "/professional-documents" },
    ] },
    // update 33: Doravo Contributors Marketplace — buy exams, assignments and question sets from verified teachers
    { id: "market", label: "Marketplace", Icon: ShoppingBag, module: "core", tabs: [
      { label: "Marketplace", page: "Marketplace", route: "/marketplace" },
    ] },
    // update 35: Live Classes (module "live", sold separately) — the school's live classrooms, lessons and attendance
    { id: "live", label: "Live Classes", Icon: Radio, module: "live", tabs: [
      { label: "Live Classes", page: "Live Classes", route: "/live" },
    ] },
    { id: "exams", label: "Examinations", Icon: MonitorCheck, module: "exams", tabs: [
      { label: "E-Assessments", page: "E-Assessments", route: "/e-assessments" },
      { label: "Main examinations", page: "E-Assessments", route: "/main-exams" },
      { label: "Invigilation", page: "Invigilator", route: "/invigilation" },
      // anyStaff: every staff account sees it (an invigilator need not have the Invigilation page); the API shows only their rooms.
      { label: "Exam room", page: "Invigilator", anyStaff: true, route: "/exam-room" },
      { label: "Examination wallet", page: "Wallet", route: "/wallet" },
    ] },
    { id: "lms", label: "Learning (LMS)", Icon: BookOpen, module: "lms", tabs: [
      { label: "LMS", page: "LMS", route: "/lms" },
    ] },
    { id: "attendance", label: "Attendance", Icon: CalendarCheck, module: "attendance", tabs: [
      { label: "Attendance report", page: "AttendanceReport", route: "/attendance-report" },
      { label: "Check-in", page: "AttendanceReport", route: "/attendance-checkin" },
    ] },
    { id: "fees", label: "Fees & Finance", Icon: Receipt, module: "fees", tabs: [
      { label: "Fees", page: "Fees", route: "/fees" },
    ] },
    { id: "boarding", label: "Boarding & Welfare", Icon: DoorOpen, module: "boarding", tabs: [
      { label: "Leave-out", page: "Leave-out", route: "/leave-out" },
      { label: "Gate", page: "Gate", route: "/gate" },
      { label: "Meals", page: "Meals", route: "/meals" },
      { label: "Kitchen", page: "Kitchen", route: "/kitchen" },
    ] },
    { id: "council", label: "Voting", Icon: Vote, module: "council", tabs: [
      { label: "Voting", page: "Student Council", route: "/student-council" },
    ] },
    { id: "timetable", label: "Timetabling", Icon: CalendarClock, module: "timetable", tabs: [
      // tt_fixed / tt_registration: Curriculum setup -> timetableMode (utils/institutionProfile.js profileAllowsTab).
      { label: "Class timetable", page: "Timetable", route: "/timetable", needs: "tt_fixed" },
      { label: "Course bulletin", page: "Timetable", route: "/course-bulletin", needs: "tt_registration" },
      { label: "Exam timetable", page: "Timetable", route: "/exam-timetable", needs: "tt_registration" },
    ] },
    { id: "practicum", label: "Practicum", Icon: FlaskConical, module: "practicum", tabs: [
      { label: "Practicum", page: "Practicum", route: "/practicum" },
    ] },
    { id: "website", label: "Website", Icon: Globe, module: "website", tabs: [
      { label: "Website", page: "Website", route: "/website" },
    ] },
  ] },
  { group: "Settings", hubs: [
    { id: "settings", label: "Settings", Icon: Settings, module: "core", tabs: [
      { label: "School settings", page: "School Settings", route: "/school-settings" },
      { label: "Curriculum setup", page: "School Settings", route: "/curriculum-setup" },
      { label: "Notifications", page: "Notifications", route: "/notifications" },
      { label: "Notification settings", fullAdmin: true, route: "/notification-settings" },
      { label: "Portal pages", fullAdmin: true, route: "/portal-pages" },
      // update 10: every office account (to enter this computer's key); computers + clashes tabs are admin only
      { label: "Offline mode", page: "School Settings", anyStaff: true, route: "/offline-school" },
    ] },
  ] },
  // update 11: interactive guides (pages/Guides.jsx); every admin-portal account, like the NavBar's Guides button
  { group: "Help", hubs: [
    { id: "guides", label: "Guides", Icon: LifeBuoy, module: "guides", tabs: [
      { label: "Guides", anyStaff: true, module: "guides", route: "/guides" },
    ] },
  ] },
];

export const STUDENT_HUBS = [
  { group: "", hubs: [
    { id: "s-dashboard", label: "Dashboard", Icon: LayoutDashboard, module: "core", tabs: [{ label: "Dashboard", path: "/student" }] },
    { id: "s-learning", label: "Learning", Icon: BookOpen, module: "lms", tabs: [
      { label: "My learning", path: "/student/learning" },
      { label: "Planner", path: "/student/planner" },
      { label: "Announcements", path: "/student/announcements" },
      { label: "Courses", path: "/student/courses" },
    ] },
    { id: "s-results", label: "My Results", Icon: BarChart3, module: "core", tabs: [
      { label: "Marks & grades", path: "/student/marks" },
      { label: "Report card", path: "/student/report" },
      { label: "Results summary", path: "/student/results" },
    ] },
    { id: "s-exams", label: "Exams", Icon: MonitorCheck, module: "exams", tabs: [
      { label: "E-Assessments", path: "/student/e-assessments" },
      { label: "Timetable", path: "/student/timetable" },
    ] },
    { id: "s-timetable", label: "Timetable", Icon: CalendarClock, module: "timetable", tabs: [
      { label: "My timetable", path: "/student/my-timetable" },
      { label: "Course registration", path: "/student/course-registration", needs: "tt_registration" },
    ] },
    { id: "s-attendance", label: "Attendance", Icon: CalendarCheck, module: "attendance", tabs: [{ label: "Attendance", path: "/student/attendance" }] },
    { id: "s-fees", label: "Fees & Finance", Icon: Wallet, module: "fees", tabs: [{ label: "Fees & Finance", path: "/student/fees" }] },
    { id: "s-boarding", label: "Boarding", Icon: Utensils, module: "boarding", tabs: [
      { label: "Meals & dining", path: "/student/meals" },
      { label: "Leave requests", path: "/student/leave" },
    ] },
    { id: "s-live", label: "Live Classes", Icon: Radio, module: "live", tabs: [{ label: "Live classes", path: "/student/live" }] }, // update 35
    { id: "s-council", label: "Voting", Icon: Vote, module: "council", tabs: [{ label: "Voting", path: "/student/council" }] },
    { id: "s-profile", label: "Profile", Icon: UserRound, module: "core", badge: "notifications", tabs: [
      { label: "Profile", path: "/student/profile" },
      { label: "Notifications", path: "/student/notifications" },
    ] },
    { id: "s-guides", label: "Guides", Icon: LifeBuoy, module: "guides", tabs: [{ label: "Guides", path: "/student/guides" }] }, // update 11
  ] },
];

export const TEACHER_HUBS = [
  { group: "", hubs: [
    { id: "t-dashboard", label: "Dashboard", Icon: LayoutDashboard, module: "core", tabs: [{ label: "Dashboard", path: "/teacher/dashboard" }] },
    { id: "t-marks", label: "Marks & Reports", Icon: PenSquare, module: "core", tabs: [
      { label: "Marks entry", path: "/teacher/marks" },
      { label: "Assessments", path: "/teacher/assessments" },
      { label: "Reports", path: "/teacher/reports" },
      { label: "Competencies & values", path: "/teacher/competencies", needs: "competencies" },
      { label: "CBET mark sheet", path: "/teacher/cbet-marks", needs: "cbet" },
    ] },
    { id: "t-exams", label: "Examinations", Icon: MonitorCheck, module: "exams", tabs: [
      { label: "E-Assessments", path: "/teacher/e-assessments" },
      { label: "Marking board", path: "/teacher/marking-leaderboard" },
      { label: "Exam room", path: "/teacher/exam-room" },
    ] },
    { id: "t-courses", label: "Courses", Icon: BookOpen, module: "lms", tabs: [{ label: "Courses", path: "/teacher/courses" }] },
    { id: "t-attendance", label: "Attendance", Icon: CalendarCheck, module: "attendance", tabs: [
      { label: "Class register", path: "/teacher/attendance" },
      { label: "Attendance report", path: "/teacher/attendance-report" },
      { label: "Check-in", path: "/teacher/attendance-checkin" },
    ] },
    // update 27: schemes of work, lesson plans, records of work (the HoD / Deputy review tab shows inside for reviewers)
    { id: "t-profdocs", label: "Professional Documents", Icon: NotebookPen, module: "core", tabs: [{ label: "Professional documents", path: "/teacher/professional-documents" }] },
    // update 33: shop (school's bought papers, ask the office to buy) + the contributor studio (sell your own papers)
    // update 35: Live Classes — classrooms, live lessons with screen share / board / notes, attendance, selling public classes
    { id: "t-live", label: "Live Classes", Icon: Radio, module: "live", tabs: [{ label: "Live classes", path: "/teacher/live" }] },
    { id: "t-market", label: "Marketplace", Icon: ShoppingBag, module: "core", tabs: [{ label: "Marketplace", path: "/teacher/marketplace" }] },
    { id: "t-timetable", label: "Timetable", Icon: CalendarClock, module: "timetable", tabs: [{ label: "My timetable", path: "/teacher/timetable" }] },
    { id: "t-practicum", label: "Practicum", Icon: FlaskConical, module: "practicum", tabs: [{ label: "Practicum", path: "/teacher/practicum" }] },
    { id: "t-students", label: "Students", Icon: Users, module: "core", tabs: [{ label: "Students", path: "/teacher/students" }] },
    { id: "t-profile", label: "Profile", Icon: UserRound, module: "core", badge: "notifications", tabs: [
      { label: "Profile", path: "/teacher/profile" },
      { label: "Notifications", path: "/teacher/notifications" },
    ] },
    { id: "t-guides", label: "Guides", Icon: LifeBuoy, module: "guides", tabs: [{ label: "Guides", path: "/teacher/guides" }] }, // update 11
  ] },
];

export const HUBS_BY_PORTAL = { admin: ADMIN_HUBS, student: STUDENT_HUBS, teacher: TEACHER_HUBS };

const lc = (s) => String(s || "").toLowerCase().replace(/\/+$/, "");
const tabTarget = (t) => t.route || t.path;

/* Does `pathname` sit on this tab (the page itself or one of its sub-pages)? Case-insensitive like the router.
   The portal home ("/student") only matches exactly, otherwise it would swallow every student page. */
export function onTab(tab, pathname) {
  const t = lc(tabTarget(tab)), p = lc(pathname);
  if (t === "/student" || t === "/dashboard" || t === "/teacher/dashboard") return p === t;
  return p === t || p.startsWith(t + "/");
}

export function hubForPath(portal, pathname) {
  for (const g of HUBS_BY_PORTAL[portal] || []) for (const h of g.hubs) if (h.tabs.some((t) => onTab(t, pathname))) return h;
  return null;
}

export function portalForPath(pathname) {
  const p = lc(pathname);
  if (p === "/student" || p.startsWith("/student/")) return "student";
  if (p.startsWith("/teacher/")) return "teacher";
  return "admin";
}

/* Pure: keep the tabs `canSee(tab)` allows; drop hubs left empty. */
export function visibleHubs(portal, canSee) {
  return (HUBS_BY_PORTAL[portal] || [])
    .map((g) => ({ ...g, hubs: g.hubs.map((h) => ({ ...h, tabs: h.tabs.filter(canSee) })).filter((h) => h.tabs.length > 0) }))
    .filter((g) => g.hubs.length > 0);
}

export const firstTarget = (hub) => tabTarget(hub.tabs[0]);
export { tabTarget };
