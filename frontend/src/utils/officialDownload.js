/* Official report downloads (update 8). The report card and the teachers' report PDFs are built on the
   device, so before building one the page asks the server whether the student / teacher must confirm
   it's them (POST /auth/recent-auth). api.js shows the "Confirm it's you" panel when needed and retries.
   Resolves true = go ahead, false = not confirmed / no connection (the message is in `onMessage`).
   Admin and finance sessions, and the report-link pages, skip the check. */
import API, { isReportLinkPath } from "../api";
import { isLongSessionUser } from "./appSession";

export async function confirmOfficialDownload(onMessage = () => {}) {
  try {
    if (typeof window !== "undefined" && isReportLinkPath(window.location.pathname)) return true;
    if (!isLongSessionUser()) return true;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      onMessage("Connect to the internet to download an official report. You can still view it here.");
      return false;
    }
    await API.post("/auth/recent-auth", { action: "download_report" });
    return true;
  } catch (err) {
    if (err?.reauthCancelled) { onMessage("Not confirmed, so the report was not downloaded."); return false; }
    if (!err?.response) { onMessage("Connect to the internet to download an official report. You can still view it here."); return false; }
    onMessage(err.response?.data?.message || "Could not start the download. Try again.");
    return false;
  }
}
