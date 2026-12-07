import React, { Suspense, useEffect } from "react";
import { useTheme } from "../../context/ThemeContext";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import PageFallback from "../../components/PageFallback";
import { clearApiCache } from "../../api";
import { usePortalPageAccess } from "../../hooks/usePortalPageAccess";
import {
  LayoutDashboard, UserRound, Bell, BarChart3, FileText, MonitorCheck,
  PenSquare, CalendarCheck, GraduationCap, ClipboardCheck, Wrench, Trophy, BookOpen, ScanLine, DoorOpen, NotebookPen,
} from "lucide-react";
import useLmsLicence from "../../hooks/useLmsLicence";
import NotInPlanPage from "../../components/NotInPlanPage";
import { visibleHubs } from "../../moduleHubs";
import useInstitutionProfile from "../../hooks/useInstitutionProfile";
import { profileAllowsTab } from "../../utils/institutionProfile";
import useHubShell from "../../hooks/useHubShell";
import useUnreadNotifications from "../../hooks/useUnreadNotifications";
import { AppShell } from "../../components/dashboard/DashboardKit";
import { clearSignedInData } from "../../utils/deviceKeep";

// Exported: the admin Portal Pages screen reads this same registry,
// so a page added here becomes controllable there automatically.
export const NAV_GROUPS = [
  {
    label: "Core Portal",
    items: [
      { name: "Dashboard",     path: "/teacher/dashboard",     Icon: LayoutDashboard },
      { name: "Notifications", path: "/teacher/notifications", Icon: Bell, badgeKey: "notifications" },
      { name: "Profile",       path: "/teacher/profile",       Icon: UserRound },
    ],
  },
  {
    label: "Academics",
    items: [
      { name: "Marks Entry",   path: "/teacher/marks",         Icon: PenSquare },
      // lms: true → shown only when the school has the LMS licence.
      { name: "Courses",       path: "/teacher/courses",       Icon: BookOpen, lms: true },
      { name: "Assessments",   path: "/teacher/assessments",   Icon: ClipboardCheck },
      { name: "E-Assessments", path: "/teacher/e-assessments", Icon: MonitorCheck },
      { name: "Practicum",     path: "/teacher/practicum",     Icon: Wrench },
      { name: "Marking Board", path: "/teacher/marking-leaderboard", Icon: Trophy },
      { name: "Exam Room",     path: "/teacher/exam-room",     Icon: DoorOpen },
    ],
  },
  {
    label: "Classes & Reports",
    items: [
      { name: "Class Register",     path: "/teacher/attendance",        Icon: CalendarCheck },
      { name: "Attendance Report",  path: "/teacher/attendance-report", Icon: FileText },
      { name: "Check-in",           path: "/teacher/attendance-checkin", Icon: ScanLine },
      { name: "Students",           path: "/teacher/students",          Icon: GraduationCap },
      { name: "Reports",            path: "/teacher/reports",           Icon: BarChart3 },
      { name: "Competencies & Values", path: "/teacher/competencies",    Icon: ClipboardCheck },
      { name: "CBET Mark Sheet",    path: "/teacher/cbet-marks",        Icon: PenSquare },
      { name: "My Timetable",       path: "/teacher/timetable",         Icon: CalendarCheck },
      { name: "Professional Documents", path: "/teacher/professional-documents", Icon: NotebookPen },
    ],
  },
];

// Pages of the LMS (kept hidden while the licence is unknown, as before).
const LMS_PATHS = new Set(NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.lms).map((i) => i.path));

export default function TeacherLayout() {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const { count: unreadCount } = useUnreadNotifications();
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  // Pages an admin switched off are hidden here, and direct visits bounce to the dashboard.
  const { loaded: pagesLoaded, isEnabled, isPathDisabled, isPathNotInPlan } = usePortalPageAccess("teacher");
  const lmsLicence = useLmsLicence();
  const profile = useInstitutionProfile();

  useEffect(() => {
    if (!pagesLoaded) return;
    // M6: a module not in the plan shows the "Not in your plan" page below instead of bouncing home.
    if (isPathDisabled(location.pathname) && !isPathNotInPlan(location.pathname)) {
      navigate("/teacher/dashboard", { replace: true });
    }
  }, [location.pathname, pagesLoaded, isPathDisabled, isPathNotInPlan, navigate]);

  // Menu: one entry per module hub (moduleHubs.js, decision M8); the hub's pages open as a list under it.
  // Show nothing until the disabled-pages list is known, so hidden pages never flash in.
  const hubs = pagesLoaded
    ? visibleHubs("teacher", (tab) => isEnabled(tab.path) && (!LMS_PATHS.has(tab.path) || lmsLicence.enabled) && profileAllowsTab(tab, profile))
    : [];
  // A hub with several pages opens the list of its pages in the sidebar (no tabs in the top bar any more).
  const shell = useHubShell("teacher", hubs, {
    badgeFor: (hub, tab) => (tab ? (tab.path.endsWith("/notifications") ? unreadCount : 0) : (hub.badge === "notifications" ? unreadCount : 0)),
  });

  // "/teacher/attendance" is a prefix of "/teacher/attendance-report", so match on
  // the full path or a following "/" rather than a bare startsWith.
  const isActivePath = (path) =>
    location.pathname === path || location.pathname.startsWith(`${path}/`);

  const logout = () => {
    clearApiCache(); // update 8: wipes the saved-on-this-phone copy and last-seen lists too
    clearSignedInData(); // keeps the device's exam-mode schedule and offline key (utils/deviceKeep.js)
    navigate("/login");
  };

  const currentName =
    NAV_GROUPS.flatMap((g) => g.items).find((m) => isActivePath(m.path))?.name || "Dashboard";

  return (
    <AppShell
      theme={theme}
      onToggleTheme={toggleTheme}
      brand={{ title: "Doravocore", subtitle: "Teacher portal" }}
      groups={shell.groups}
      isActive={shell.isActive}
      onNavigate={shell.onNavigate}
      onIntent={shell.onIntent}
      user={{
        name: user.name || user.username || "Teacher",
        meta: user.subject || user.staffId || "Teacher",
        onClick: () => navigate("/teacher/profile"),
      }}
      onLogout={logout}
      title={currentName}
      routeKey={location.pathname}
    >
      {!pagesLoaded ? null
        : isPathNotInPlan(location.pathname) ? <NotInPlanPage portal="teacher" pageKey={location.pathname} />
        : !isPathDisabled(location.pathname) ? <Suspense fallback={<PageFallback />}><Outlet /></Suspense> : null}
    </AppShell>
  );
}
