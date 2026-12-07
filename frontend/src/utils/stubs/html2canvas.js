/* Update 19 (report overhaul Phase 5): html2canvas is no longer part of Doravo. Every PDF is drawn
   by the server (or, offline, by jsPDF from data), never by screenshotting the page. jsPDF still
   references html2canvas for its doc.html() feature, which the app does not use; vite.config.js
   points that import here so the 200 KB library is not built or precached for offline use. */
export default function html2canvas() {
  return Promise.reject(new Error("html2canvas is not included in this build: PDFs are drawn from data, not from the screen."));
}
