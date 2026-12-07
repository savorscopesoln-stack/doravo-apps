import React, { Suspense } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { AppShell } from "./DashboardKit";
import PageFallback from "../PageFallback";
import { useTheme } from "../../context/ThemeContext";
import useHubAccess from "../../hooks/useHubAccess";
import useHubShell from "../../hooks/useHubShell";
import useUnreadNotifications from "../../hooks/useUnreadNotifications";
import { visibleHubs } from "../../moduleHubs";
import useInstitutionProfile from "../../hooks/useInstitutionProfile";
import { profileAllowsTab } from "../../utils/institutionProfile";
import { clearApiCache } from "../../api";
import { wipeOfflineDeviceData } from "../../utils/lmsOfflineWipe";

/* =========================================================================
   ADMIN LAYOUT — keeps the admin sidebar on every admin page (it used to exist on the Dashboard only, and
   the other pages relied on tabs in the top bar). Each page still sits inside its own ProtectedRoute in
   App.jsx; someone who is not on the admin portal gets the bare page, so ProtectedRoute can send them on
   without the admin menu flashing first.
========================================================================= */
const ADMIN_ROLES = ["admin", "module_admin", "sub_admin", "sub_admin_2"];
const readUser = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const formatRole = (r = "") => String(r).replace(/_/g, " ");

export default function AdminLayout() {
  const user = localStorage.getItem("token") ? readUser() : null;
  const role = String(user?.role || "").toLowerCase();
  if (!user || user.examOnly || !ADMIN_ROLES.includes(role)) return <Outlet />;
  return <AdminShell user={user} />;
}

function AdminShell({ user }) {
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { count: unread } = useUnreadNotifications();
  const { canSee } = useHubAccess("admin");
  const profile = useInstitutionProfile();
  const hubs = visibleHubs("admin", (tab) => canSee(tab) && profileAllowsTab(tab, profile));

  const { groups, isActive, onNavigate, onIntent } = useHubShell("admin", hubs, {
    badgeFor: (hub, tab) => (tab
      ? (tab.page === "Notifications" ? unread : 0)
      : (hub.tabs.some((t) => t.page === "Notifications") ? unread : 0)),
  });

  const logout = () => {
    wipeOfflineDeviceData();
    clearApiCache();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    window.location.href = "/login";
  };

  return (
    <AppShell
      theme={theme}
      onToggleTheme={toggleTheme}
      brand={{ title: "Doravocore", subtitle: "Administration" }}
      groups={groups}
      isActive={isActive}
      onNavigate={onNavigate}
      onIntent={onIntent}
      user={{ name: user.username || "User", meta: formatRole(user.role || "sub_admin"), onClick: () => navigate("/profile") }}
      onLogout={logout}
      routeKey={pathname}
    >
      <Suspense fallback={<PageFallback />}><Outlet /></Suspense>
    </AppShell>
  );
}
