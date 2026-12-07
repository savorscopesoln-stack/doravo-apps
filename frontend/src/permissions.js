/* =========================================================
   SUB-ADMIN PAGE PERMISSIONS
   Single source of truth for the pages an admin can grant a
   "sub_admin" account access to at setup time. Keep the keys
   here in sync with backend/utils/pages.js — they must be the
   exact same strings, since that's what's stored on the
   account and sent back after login.
========================================================= */

export const PAGES = [
  { key: "Dashboard",        label: "Dashboard",         route: "/dashboard" },
  { key: "Students",         label: "Students",          route: "/students" },
  { key: "Teachers",         label: "Teachers",          route: "/teachers" },
  { key: "Marks",            label: "Marks",              route: "/Marks" },
  { key: "E-Assessments",    label: "E-Assessments",     route: "/e-assessments" },
  { key: "Practicum",        label: "Practicum",         route: "/practicum" },
  { key: "Timetable",        label: "Timetabling",       route: "/timetable" },
  { key: "Professional Documents", label: "Professional Documents", route: "/professional-documents" },
  { key: "Marketplace",      label: "Marketplace",       route: "/marketplace" },
  { key: "Live Classes",     label: "Live Classes",      route: "/live" },
  { key: "Registration",     label: "Registration",      route: "/registration" },
  { key: "Users",            label: "Users",              route: "/Users" },
  { key: "Password Reset",   label: "Password Reset",    route: "/password-reset" },
  { key: "Leave-out",        label: "Leave-out",          route: "/leave-out" },
  { key: "Meals",            label: "Meals",               route: "/meals" },
  { key: "AttendanceReport", label: "Attendance Report",  route: "/attendance-report" },
  { key: "Reports",          label: "Reports",             route: "/reports" },
  { key: "Graduation",       label: "Graduation",         route: "/graduation" },
  { key: "Notifications",    label: "Notifications",      route: "/notifications" },
  { key: "Student Council",  label: "Voting",    route: "/student-council" },
  { key: "Gate",             label: "Gate",                route: "/gate" },
  { key: "Kitchen",          label: "Kitchen",             route: "/kitchen" },
  { key: "Profile Change Requests", label: "Profile Change Requests", route: "/profile-change-requests" },
  { key: "Website",          label: "Website",             route: "/website" },
  { key: "School Settings",  label: "School Settings",     route: "/school-settings" },
  { key: "Wallet",           label: "Examination Wallet",  route: "/wallet" },
  { key: "LMS",              label: "LMS",                 route: "/lms" },
  { key: "Fees",             label: "Fees",                route: "/fees" },
  { key: "Invigilator",      label: "Invigilation",        route: "/invigilation" },
];

export const PAGE_KEYS = PAGES.map((p) => p.key);

export const getStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem("user") || "{}");
  } catch {
    return {};
  }
};

/* Three independent tiers whose access is scoped to whichever pages
   were granted at setup: "sub_admin" and "sub_admin_2" are two
   equally-capable limited-access tiers; "module_admin" is the same
   page-scoping but paired with full admin CAPABILITIES everywhere
   else in the app (see backend/middleware/authMiddleware.js's
   authorize() bypass) — for someone who should be able to fully
   manage whatever they're let into, without being handed every page
   in the system the way a plain "admin" is. */
export const SUB_ADMIN_ROLES = ["sub_admin", "sub_admin_2"];
export const PAGE_SCOPED_ROLES = [...SUB_ADMIN_ROLES, "module_admin"];

/* Does this user have access to the given page key?
   - "admin" always has full access.
   - "sub_admin" / "sub_admin_2" / "module_admin" only have whatever
     pages were granted at setup. */
export const hasPage = (user, pageKey) => {
  const role = String(user?.role || "").toLowerCase();
  if (role === "admin") return true;
  if (!PAGE_SCOPED_ROLES.includes(role)) return false;
  const perms = Array.isArray(user?.permissions) ? user.permissions : [];
  return perms.includes(pageKey);
};

/* Where should this user land after login? Admins/teachers/students go to
   their fixed home page; a page-scoped account (sub_admin, sub_admin_2,
   or module_admin) goes to the first page they were granted (falls back
   to /dashboard, which will just bounce to /unauthorized if they truly
   have nothing — better than a broken redirect). */
export const getDefaultRoute = (user) => {
  const role = String(user?.role || "").toLowerCase();

  if (role === "student") return "/student";
  if (role === "teacher") return "/teacher";
  if (role === "admin") return "/dashboard";

  if (PAGE_SCOPED_ROLES.includes(role)) {
    const perms = Array.isArray(user?.permissions) ? user.permissions : [];
    const firstAllowed = PAGES.find((p) => perms.includes(p.key));
    return firstAllowed ? firstAllowed.route : "/dashboard";
  }

  return "/dashboard";
};
