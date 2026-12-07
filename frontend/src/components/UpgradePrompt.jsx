import React from "react";
import { Lock, ArrowLeft } from "lucide-react";
import { ensureThemeTokens } from "../utils/themeTokens";
import { StatusCard, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   Shown when the API answers 403 MODULE_NOT_LICENSED (see api.js, which lets
   that code pass through without logging the user out). Reusable by every
   LMS screen:
     <UpgradePrompt module="lms" flag="lms_quizzes" />
   Use isModuleNotLicensed(error) to decide when to render it.

   Was: a 520px-wide card centred with a margin.
   Now: the dashboard's centred status card (same as the other "not available"
   states), with a lock icon, plain wording and a kit "Go back" button. The
   feature flag is shown as a small code chip so support can read it off.

   Exports and props (unchanged): default UpgradePrompt({ module, flag, onBack }),
   named isModuleNotLicensed(err).
========================================================================= */
export const isModuleNotLicensed = (err) =>
  err?.response?.status === 403 && err?.response?.data?.code === "MODULE_NOT_LICENSED";

/* Names match backend utils/moduleRegistry.js (labels) and the add-ons sold separately. */
const MODULE_NAMES = {
  lms: "The Learning Management System", exams: "Examinations", attendance: "Attendance", fees: "Fees & Finance",
  boarding: "Boarding & Welfare", council: "Voting (student elections)", practicum: "Practicum", website: "The School Website",
  guides: "Interactive guides",
};
const FLAG_NAMES = { exams_ai: "AI Marking", exams_offline: "Secure Offline Exams and Invigilation" };

export default function UpgradePrompt({ module = "lms", flag = null, onBack }) {
  ensureThemeTokens();
  const what = FLAG_NAMES[flag] || MODULE_NAMES[module] || "This module";
  return (
    <div style={{ fontFamily: "'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" }}>
    <StatusCard
      Icon={Lock}
      title="Not included in your plan"
      message={`${what} is not part of your institution's plan. Please contact Doravo to add it.`}
    >
      {flag && (
        <p style={{ margin: "0 0 16px", fontSize: 12.5, color: "var(--text-muted)" }}>
          Feature:{" "}
          <code style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12, padding: "2px 6px", borderRadius: 6, background: "var(--hover)", border: "1px solid var(--border)", color: "var(--text-secondary)" }}>
            {flag}
          </code>
        </p>
      )}
      {onBack && <Button Icon={ArrowLeft} onClick={onBack}>Go back</Button>}
    </StatusCard>
    </div>
  );
}
