/* QR + face / RFID check-in — shared helpers for the student check-in page and the staff
   Check-in module. Backend: /api/attendance-checkin (routes/attendanceCheckin.js). */
import API from "../api";

export const ATT_BASE = "/attendance-checkin";

/* Every read here is live (rotating QR codes, open registers, photos), so it must never come from the
   GET cache in api.js / utils/apiCache.js. "/attendance" in NEVER_PREFIXES only covers "/attendance/…",
   not "/attendance-checkin", so each call opts out explicitly. */
export const attGet = (url, config = {}) => API.get(url, { ...config, noCache: true });

export const STATUS = {
  present: { label: "Present", tone: "success" },
  late: { label: "Late", tone: "warning" },
  excused: { label: "Excused", tone: "info" },
  absent: { label: "Absent", tone: "danger" },
  open: { label: "Not yet", tone: undefined },
};
export const METHOD = { qr_face: "QR + face", rfid: "ID card", manual: "Marked by staff" };
export const STATE = {
  open: { label: "Open", tone: "success" },
  scheduled: { label: "Not open yet", tone: "info" },
  closed: { label: "Closed", tone: undefined },
};
export const PERIODS = ["Morning", "Afternoon", "Evening prep", "Assembly"];

export const errMsg = (e, fallback = "Something went wrong. Try again.") => {
  if (e?.response?.data?.message) return e.response.data.message;
  // axios: no response at all (offline, server asleep, request blocked by the browser)
  if (e?.isAxiosError && !e.response) return "Could not reach the school server. Check your connection and try again.";
  return e?.message && !/status code/i.test(e.message) ? e.message : fallback;
};
export const errCode = (e) => e?.response?.data?.code || null;

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const addDaysISO = (iso, n) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
/** Local date + "HH:MM" → ISO timestamp (the browser's time zone, i.e. the school's). */
export const localToIso = (date, time) => new Date(`${date}T${time || "00:00"}:00`).toISOString();
export const timeOf = (iso) => (iso ? new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "");
export const fmtDate = (d, opts = { day: "2-digit", month: "short", year: "numeric" }) => {
  if (!d) return "—";
  const x = /^\d{4}-\d{2}-\d{2}$/.test(String(d)) ? new Date(`${d}T12:00:00`) : new Date(d);
  return Number.isNaN(x.getTime()) ? String(d) : x.toLocaleDateString("en-GB", opts);
};
export const fmtDateTime = (d) => (d ? `${fmtDate(d)}, ${timeOf(d)}` : "—");
export const classesLabel = (classes = []) => (classes.includes("*") ? "Whole school" : classes.join(", "));
export const metres = (m) => (m == null ? "" : m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

/** A random id kept on this phone, so one phone checking in several students can be flagged. */
export function deviceId() {
  try {
    let id = localStorage.getItem("att_device_id");
    if (!id) {
      id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`).replace(/-/g, "").slice(0, 32);
      localStorage.setItem("att_device_id", id);
    }
    return id;
  } catch {
    return "";
  }
}

/** Resolves { lat, lng, accuracy } or rejects with a message a student can act on. */
export function getPosition({ timeout = 15000 } = {}) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This browser cannot share your location. Use Chrome or Safari on your phone."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy) }),
      (e) => reject(new Error(
        e.code === 1 ? "Location is blocked. Allow location for this site in your browser settings, then try again."
          : e.code === 3 ? "Finding your location took too long. Step near a window and try again."
            : "Your location could not be found. Turn on location (GPS) and try again.",
      )),
      { enableHighAccuracy: true, timeout, maximumAge: 10000 },
    );
  });
}

/** Reads ?c= from a scanned link, or returns the raw text. */
export const codeFromScan = (text) => {
  const s = String(text || "").trim();
  const m = s.match(/[?&]c=([^&#\s]+)/);
  return m ? decodeURIComponent(m[1]) : s;
};
/** Link encoded in the classroom QR: opening it with the phone camera lands on the check-in page. */
export const checkinLink = (code) => `${window.location.origin}/student/attendance?c=${encodeURIComponent(code)}`;

/** Face photos are private: fetched with the signed-in token and shown from a blob URL. */
const photoCache = new Map();
export async function loadPhoto(checkinId) {
  if (photoCache.has(checkinId)) return photoCache.get(checkinId);
  const p = attGet(`${ATT_BASE}/photos/${checkinId}`, { responseType: "blob" })
    .then((r) => URL.createObjectURL(r.data instanceof Blob ? r.data : new Blob([r.data], { type: "image/jpeg" })))
    .catch((e) => { photoCache.delete(checkinId); throw e; });
  photoCache.set(checkinId, p);
  return p;
}

export async function downloadReportPdf({ cls, from, to, school }) {
  const r = await attGet(`${ATT_BASE}/report.pdf`, { params: { class: cls, from, to, school }, responseType: "blob" });
  const blob = r.data instanceof Blob ? r.data : new Blob([r.data], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `Attendance ${cls} ${from}${to && to !== from ? ` to ${to}` : ""}.pdf`.replace(/[\\/:*?"<>|]/g, "-");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Card numbers as the backend stores them: "04:a2:1b" → "04A21B". */
export const normalizeUid = (raw) => String(raw || "").trim().toUpperCase().replace(/[\s:-]/g, "").replace(/^0X/, "");

/** Draws the current video frame to a JPEG (max 480 px wide). */
export function frameToJpeg(video, { maxW = 480, quality = 0.78, mirror = false } = {}) {
  const w0 = video.videoWidth || 640;
  const h0 = video.videoHeight || 480;
  const scale = Math.min(1, maxW / w0);
  const c = document.createElement("canvas");
  c.width = Math.round(w0 * scale);
  c.height = Math.round(h0 * scale);
  const g = c.getContext("2d");
  if (mirror) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(video, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob((b) => res(b), "image/jpeg", quality));
}

export function cameraError(e) {
  const n = e && e.name;
  if (n === "NotAllowedError" || n === "SecurityError") return "Camera access is blocked. Allow the camera for this site in your browser settings, then try again.";
  if (n === "NotFoundError" || n === "OverconstrainedError") return "No camera was found on this device.";
  if (n === "NotReadableError") return "The camera is being used by another app. Close it and try again.";
  return "The camera could not start. Try again, or use another browser.";
}
