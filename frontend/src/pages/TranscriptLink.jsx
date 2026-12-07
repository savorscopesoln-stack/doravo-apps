import React, { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import API from "../api";
import { FileWarning } from "lucide-react";
import { StatusCard } from "../components/dashboard/DashboardKit";
import TranscriptSheet from "../components/TranscriptSheet";

/* =========================================================================
   TRANSCRIPT LINK PAGE  —  /t/:token   (public, no login)

   Opened from the link a school sends a student. The token is sent as a Bearer
   token to GET /auth/transcript-link/view, which returns that one student's
   transcript as data; the page draws the full transcript on screen the way a
   report card is drawn (components/TranscriptSheet.jsx).

   The Download button is on top. Only when it is pressed does the page ask for
   the PDF (GET /auth/transcript-link) — that request is what the school's
   download history records. Nothing is stored in the browser, and no one is
   signed in or out.
========================================================================= */
const errorMessage = (err, fallback) => err?.response?.data?.message || fallback;

export default function TranscriptLink() {
  const { token } = useParams();
  const [state, setState] = useState({ status: "loading", message: "" });
  const [data, setData] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await API.get("/auth/transcript-link/view", { headers: { Authorization: `Bearer ${token}` } });
        if (cancelled) return;
        setData(res.data);
        setState({ status: "ready", message: "" });
      } catch (err) {
        if (!cancelled) setState({ status: "error", message: errorMessage(err, "This link could not be opened. Check your connection and try again.") });
      }
    })();
    return () => { cancelled = true; };
  }, [token]);

  const download = useCallback(async () => {
    setDownloadError("");
    setDownloading(true);
    try {
      const res = await API.get("/auth/transcript-link", { headers: { Authorization: `Bearer ${token}` }, responseType: "blob" });
      const disposition = res.headers?.["content-disposition"] || "";
      const name = /filename="?([^"]+)"?/i.exec(disposition)?.[1] || data?.filename || "transcript.pdf";
      const url = window.URL.createObjectURL(new Blob([res.data], { type: "application/pdf" }));
      const a = document.createElement("a");
      a.href = url; a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
    } catch (err) {
      // the error body arrives as a Blob because the request asked for a PDF
      let message = "Could not download your transcript. Check your connection and try again.";
      try {
        const text = await err?.response?.data?.text?.();
        if (text) message = JSON.parse(text).message || message;
      } catch { /* keep the generic message */ }
      setDownloadError(message);
    } finally {
      setDownloading(false);
    }
  }, [token, data]);

  if (state.status === "ready") {
    return <TranscriptSheet data={data} onDownload={download} downloading={downloading} error={downloadError} />;
  }

  if (state.status === "loading") return <StatusCard loading title="Preparing your transcript…" />;
  return <StatusCard error Icon={FileWarning} title="Can't open this transcript" message={state.message} />;
}
