import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import API from "../api";
import { FileWarning } from "lucide-react";
import { StatusCard } from "../components/dashboard/DashboardKit";
import StudentDownloadHub from "../components/StudentDownloadHub";
import PassportPhotoStep from "../components/PassportPhotoStep";

/* =========================================================================
   REPORT LINK PAGE  —  /r/:token   (public, no login)

   Opened from the download link a school sends to a student. The link's token
   is swapped (POST /auth/report-link) for a short-lived REPORT-ONLY session
   that is kept in this tab's sessionStorage — NOT localStorage — so opening a
   student's link never signs anyone out of, or into, the normal portal on the
   same browser. api.js and StudentReport.jsx use that session only while the
   address starts with /r/. Then the normal report form page is shown, with its
   own Download PDF button.
========================================================================= */
export default function ReportLink() {
  const { token } = useParams();
  const [state, setState] = useState({ status: "loading", message: "" });
  const [downloads, setDownloads] = useState({ mode: "report" });
  const [photoStep, setPhotoStep] = useState(null); // { token, name } while the student still has to add a passport photo

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        sessionStorage.removeItem("report_link_token");
        sessionStorage.removeItem("report_link_user");
        sessionStorage.removeItem("report_link_downloads");
        const res = await API.post("/auth/report-link", {}, { headers: { Authorization: `Bearer ${token}` } });
        if (cancelled) return;
        sessionStorage.setItem("report_link_token", res.data.token);
        sessionStorage.setItem("report_link_user", JSON.stringify(res.data.user));
        sessionStorage.setItem("report_link_downloads", JSON.stringify(res.data.downloads || {}));
        setDownloads(res.data.downloads || { mode: "report" });
        // No passport photo on file yet: ask for it right here before showing the report form
        // (unless the school has switched the photo requirement off).
        if (!res.data.user?.photoUrl && res.data.downloads?.requirePhoto !== false) setPhotoStep({ token: res.data.token, name: res.data.user?.name || "" });
        setState({ status: "ready", message: "" });
      } catch (err) {
        if (cancelled) return;
        setState({
          status: "error",
          message: err?.response?.data?.message || "This link could not be opened. Please check your connection and try again.",
        });
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  if (state.status === "ready" && photoStep) {
    return (
      <div className="dc-center">
        <PassportPhotoStep
          name={photoStep.name}
          token={photoStep.token}
          onDone={(data) => {
            sessionStorage.setItem("report_link_token", data.token);
            sessionStorage.setItem("report_link_user", JSON.stringify(data.user));
            sessionStorage.setItem("report_link_downloads", JSON.stringify(data.downloads || downloads || {}));
            setDownloads(data.downloads || downloads);
            setPhotoStep(null);
          }}
        />
      </div>
    );
  }

  if (state.status === "ready") return <StudentDownloadHub downloads={downloads} />;

  if (state.status === "loading") return <StatusCard loading title="Opening your report form…" />;
  return <StatusCard error Icon={FileWarning} title="Can't open this report form" message={state.message} />;
}