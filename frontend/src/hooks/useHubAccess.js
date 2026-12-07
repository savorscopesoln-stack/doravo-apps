import { useCallback } from "react";
import { getStoredUser, hasPage } from "../permissions";
import useTenantPageAccess from "./useTenantPageAccess";
import useModules from "./useModules";
import { usePortalPageAccess } from "./usePortalPageAccess";

/* May the signed-in user see this hub tab (moduleHubs.js)?
     admin portal: the page permission (hasPage), Finance / plan locks (GET /tenant/pages), full-admin-only pages
     student / teacher: Portal Pages switches + Finance / plan locks (GET /portal-pages/:portal)
   Both hooks are always called (rules of hooks); the one for the other portal is simply not used. */
const FULL_ADMIN = ["admin", "module_admin"];

export default function useHubAccess(portal) {
  const admin = useTenantPageAccess();
  const portalAccess = usePortalPageAccess(portal === "admin" ? null : portal);
  const mods = useModules();
  const user = getStoredUser();
  const role = String(user?.role || "").toLowerCase();

  const canSee = useCallback((tab) => {
    // tab.module: a tab with no page key that still belongs to a module Finance can switch off (Guides, update 12)
    if (tab.module && !mods.has(tab.module)) return false;
    if (portal === "admin") {
      if (tab.fullAdmin) return FULL_ADMIN.includes(role);
      if (tab.anyStaff) return !admin.isAdminPageOff(tab.page) && !admin.isAdminPageNotInPlan?.(tab.page);
      // alsoPage: a second page key that also opens the tab (e.g. Ranks: Teachers or Students).
      return [tab.page, tab.alsoPage].filter(Boolean).some((k) => hasPage(user, k) && !admin.isAdminPageOff(k));
    }
    return portalAccess.isEnabled(tab.path);
  }, [portal, role, user, admin, portalAccess, mods]);

  const loaded = (portal === "admin" ? admin.loaded : portalAccess.loaded) && mods.loaded;
  return { loaded, canSee };
}
