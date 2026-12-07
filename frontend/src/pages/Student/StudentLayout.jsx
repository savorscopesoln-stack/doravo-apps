import React, { Suspense, useEffect } from "react";
import { useTheme } from "../../context/ThemeContext";
import { Outlet, useNavigate, useLocation } from "react-router-dom";
import PageFallback from "../../components/PageFallback";
import FeeLockGate from "../../components/fees/FeeLockGate";
import { usePortalPageAccess } from "../../hooks/usePortalPageAccess";
import { clearApiCache } from "../../api";
import useUnreadNotifications from "../../hooks/useUnreadNotifications";
import {
  LayoutDashboard, UserRound, Bell, BarChart3, FileText, MonitorCheck,
  Trophy, CalendarDays, CalendarCheck, Wallet, Utensils, DoorOpen,
  Vote, BookOpen, Megaphone,
} from "lucide-react";
import useLmsLicence from "../../hooks/useLmsLicence";
import NotInPlanPage from "../../components/NotInPlanPage";
import { visibleHubs } from "../../moduleHubs";
import useHubShell from "../../hooks/useHubShell";
import { wipeOfflineDeviceData } from "../../utils/lmsOfflineWipe";
import { AppShell } from "../../components/dashboard/DashboardKit";

// Exported: the admin Portal Pages screen reads this same registry,
// so a page added here becomes controllable there automatically.
export const NAV_GROUPS = [
  {
    label: "Core Portal",
    items: [
      { name: "Dashboard",     path: "/student",               Icon: LayoutDashboard },
      { name: "Profile",       path: "/student/profile",        Icon: UserRound },
      { name: "Notifications", path: "/student/notifications",  Icon: Bell, badgeKey: "notifications" },
    ],
  },
  {
    label: "Academics",
    items: [
      // lms: true → shown only when the school has the LMS licence.
      { name: "My Learning",      path: "/student/learning",       Icon: BookOpen, lms: true },
      { name: "My Planner",       path: "/student/planner",        Icon: CalendarDays, lms: true },
      { name: "Announcements",    path: "/student/announcements",  Icon: Megaphone, lms: true },
      { name: "Courses",          path: "/student/courses",        Icon: BookOpen, lms: true },
      { name: "Marks & Grades",   path: "/student/marks",          Icon: BarChart3 },
      { name: "Report Card",      path: "/student/report",         Icon: FileText },
      { name: "E-Assessments",    path: "/student/e-assessments",  Icon: MonitorCheck },
      { name: "Results Summary",  path: "/student/results",        Icon: Trophy },
      { name: "Class Timetable",  path: "/student/timetable",      Icon: CalendarDays },
      { name: "My Timetable",     path: "/student/my-timetable",   Icon: CalendarDays },
      { name: "Course Registration", path: "/student/course-registration", Icon: BookOpen },
    ],
  },
  {
    label: "Management",
    items: [
      { name: "Attendance",      path: "/student/attendance",        Icon: CalendarCheck },
      { name: "Fees & Finance",  path: "/student/fees",              Icon: Wallet },
      { name: "Meals & Dining",  path: "/student/meals",             Icon: Utensils },
      { name: "Leave Requests",  path: "/student/leave",             Icon: DoorOpen },
      { name: "Voting",          path: "/student/council",           Icon: Vote },
    ],
  },
];

// Pages of the LMS (kept hidden while the licence is unknown, as before).
const LMS_PATHS = new Set(NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.lms).map((i) => i.path));

export default function StudentLayout() {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  const user = JSON.parse(localStorage.getItem("user") || "{}");

  // Pages an admin switched off are hidden here, and direct visits bounce to the dashboard.
  const { loaded: pagesLoaded, isEnabled, isPathDisabled, isPathNotInPlan } = usePortalPageAccess("student");
  const { count: unreadCount } = useUnreadNotifications();
  const lmsLicence = useLmsLicence();

  useEffect(() => {
    if (!pagesLoaded) return;
    // M6: a module not in the plan shows the "Not in your plan" page below instead of bouncing home.
    if (isPathDisabled(location.pathname) && !isPathNotInPlan(location.pathname)) {
      navigate("/student", { replace: true });
    }
  }, [location.pathname, pagesLoaded, isPathDisabled, isPathNotInPlan, navigate]);

  // Menu: one entry per module hub (moduleHubs.js, decision M8); the hub's pages open as a list under it.
  // Show nothing until the disabled-pages list is known, so hidden pages never flash in.
  const hubs = pagesLoaded
    ? visibleHubs("student", (tab) => isEnabled(tab.path) && (!LMS_PATHS.has(tab.path) || lmsLicence.enabled))
    : [];
  // A hub with several pages opens the list of its pages in the sidebar (no tabs in the top bar any more).
  const shell = useHubShell("student", hubs, {
    badgeFor: (hub, tab) => (tab ? (tab.path.endsWith("/notifications") ? unreadCount : 0) : (hub.badge === "notifications" ? unreadCount : 0)),
  });

  const isActivePath = (path) => {
    if (path === "/student") return location.pathname === "/student";
    return location.pathname.startsWith(path);
  };

  const logout = () => {
    wipeOfflineDeviceData();
    clearApiCache();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  const currentName =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => isActivePath(i.path))?.name || "Dashboard";

  return (
    <AppShell
      theme={theme}
      onToggleTheme={toggleTheme}
      brand={{ title: "Doravocore", subtitle: "Student portal" }}
      groups={shell.groups}
      isActive={shell.isActive}
      onNavigate={shell.onNavigate}
      onIntent={shell.onIntent}
      user={{
        name: user.name || user.username || "Student",
        meta: user.admissionNo || user.studentClass || "Student",
        onClick: () => navigate("/student/profile"),
      }}
      onLogout={logout}
      title={currentName}
      routeKey={location.pathname}
    >
      {/* Pages the fees office paused for overdue fees show a "Pay fees" notice instead (the API enforces it too). */}
      {!pagesLoaded ? null
        : isPathNotInPlan(location.pathname) ? <NotInPlanPage portal="student" pageKey={location.pathname} />
        : !isPathDisabled(location.pathname) ? <FeeLockGate path={location.pathname}><Suspense fallback={<PageFallback />}><Outlet /></Suspense></FeeLockGate> : null}
    </AppShell>
  );
}
