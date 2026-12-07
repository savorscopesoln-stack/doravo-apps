import React from "react";
import { useNavigate } from "react-router-dom";
import UpgradePrompt from "./UpgradePrompt";
import { HUBS_BY_PORTAL } from "../moduleHubs";

/* =========================================================================
   NOT IN YOUR PLAN  (decision M6)
   Menus hide modules the school has not licensed. Someone who still opens one by a direct link or an old
   bookmark sees this full page (no popup, UI rules §2) instead of being bounced away without a reason.
   The module is found from the page (admin page key or portal path) through moduleHubs.js.
========================================================================= */
const ADDON_PAGES = { Invigilator: "exams_offline" };

function moduleFor(portal, pageKey) {
  for (const g of HUBS_BY_PORTAL[portal] || []) {
    for (const h of g.hubs) {
      if (h.tabs.some((t) => (portal === "admin" ? t.page === pageKey : pageKey === t.path || String(pageKey).startsWith(t.path + "/")))) return h.module;
    }
  }
  return null;
}

export default function NotInPlanPage({ portal = "admin", pageKey }) {
  const navigate = useNavigate();
  const home = portal === "student" ? "/student" : portal === "teacher" ? "/teacher/dashboard" : "/dashboard";
  const mod = moduleFor(portal, pageKey) || "module";
  return (
    <div style={{ minHeight: "calc(100vh - var(--navbar-h, 0px))", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, background: "var(--bg)" }}>
      <div style={{ width: "100%" }}>
        <UpgradePrompt module={mod} flag={portal === "admin" ? ADDON_PAGES[pageKey] || null : null} onBack={() => navigate(home, { replace: true })} />
      </div>
    </div>
  );
}
