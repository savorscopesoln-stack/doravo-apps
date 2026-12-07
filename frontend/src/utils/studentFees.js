/* Student fees — shared helpers for the student Fees page, the admin Fees module and the
   fee-lock gate. All calls go to the backend under /api/student-fees (see routes/studentFees.js). */
import API from "../api";

export const FEES_BASE = "/student-fees";

const nf = new Intl.NumberFormat("en-KE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf0 = new Intl.NumberFormat("en-KE", { maximumFractionDigits: 0 });

/** "KES 12,500.00" (negative → "-KES 500.00") */
export const kes = (n, { whole = false } = {}) => {
  const v = Number(n) || 0;
  const s = (whole ? nf0 : nf).format(Math.abs(v));
  return `${v < 0 ? "-" : ""}KES ${s}`;
};
/** Short form for metric tiles: 1,250,000 → "1.25M" */
export const kesShort = (n) => {
  const v = Number(n) || 0;
  const a = Math.abs(v);
  if (a >= 1e6) return `${(v / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e4) return `${(v / 1e3).toFixed(0)}K`;
  return nf0.format(v);
};

export const fmtDate = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return String(d).slice(0, 10);
  return x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
export const fmtDateTime = (d) => {
  if (!d) return "—";
  const x = new Date(d);
  if (Number.isNaN(x.getTime())) return String(d);
  return `${x.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}, ${x.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}`;
};
export const todayISO = () => {
  const d = new Date(Date.now() + 3 * 3600 * 1000); // East Africa Time
  return d.toISOString().slice(0, 10);
};

/** 07xx / 01xx / 2547xx / +2547xx → "2547xxxxxxxx", or null. Mirrors the backend. */
export const normalizeKePhone = (raw) => {
  let d = String(raw || "").replace(/\D/g, "");
  if (d.startsWith("254")) d = d.slice(3);
  else if (d.startsWith("0")) d = d.slice(1);
  return /^(7|1)\d{8}$/.test(d) ? `254${d}` : null;
};
export const displayPhone = (p) => {
  const n = normalizeKePhone(p);
  return n ? `0${n.slice(3, 6)} ${n.slice(6, 9)} ${n.slice(9)}` : String(p || "");
};

/** Fill an account format such as "{account}#{admNo}" for one student. */
export const fillAccount = (format, { account = "", admNo = "" } = {}) =>
  String(format || "{account}").replaceAll("{account}", account).replaceAll("{admNo}", admNo);

export const PAYMENT_STATUS = {
  confirmed: { label: "Confirmed", tone: "success" },
  unmatched: { label: "To match", tone: "warning" },
  reversed: { label: "Reversed", tone: "danger" },
};
export const INTENT_STATUS = {
  pending: { label: "Waiting", tone: "info" },
  completed: { label: "Paid", tone: "success" },
  cancelled: { label: "Cancelled", tone: undefined },
  failed: { label: "Failed", tone: "danger" },
};
export const MANUAL_METHODS = [
  { key: "cash", label: "Cash" },
  { key: "cheque", label: "Cheque" },
  { key: "bank_slip", label: "Bank deposit slip" },
  { key: "bank_transfer", label: "Bank transfer / PesaLink" },
  { key: "other", label: "Other" },
];

export const errMsg = (e, fallback = "Something went wrong. Try again.") =>
  e?.response?.data?.message || (e?.response?.status === 402 ? "This feature is paused until fees are paid." : null) || (e?.message && !/^Request failed/.test(e.message) ? e.message : null) || fallback;

/** Download a receipt PDF (student: own payments only; admin: any). */
export async function downloadReceipt(paymentId, { admin = false, receiptNo } = {}) {
  const url = `${FEES_BASE}/${admin ? "admin" : "me"}/payments/${paymentId}/receipt.pdf`;
  const res = await API.get(url, { responseType: "blob" });
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/pdf" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Receipt-${receiptNo || paymentId}.pdf`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}

/** Download the official fee statement PDF (update 17): every charge and payment with a running balance,
    registered with a verification code. Student: own account; admin: any learner. */
export async function downloadStatement({ admin = false, studentId, name } = {}) {
  const url = admin ? `${FEES_BASE}/admin/students/${studentId}/statement.pdf` : `${FEES_BASE}/me/statement.pdf`;
  const res = await API.get(url, { responseType: "blob" });
  const blob = res.data instanceof Blob ? res.data : new Blob([res.data], { type: "application/pdf" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `Fee-statement-${String(name || "learner").replace(/[^\w.-]+/g, "-")}.pdf`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  return { docNo: res.headers?.["x-doc-no"] || null, code: res.headers?.["x-doc-code"] || null };
}

/* ---------- fee locks (student side) ---------- */

/** Student route → lock feature key (must match LOCKABLE_FEATURES on the backend).
    `readOnlyOpen` features block only new requests (the backend uses writesOnly), so the page
    stays visible with a notice instead of being replaced. */
export const FEATURE_ROUTES = [
  { feature: "results", prefixes: ["/student/marks", "/student/report", "/student/results"] },
  { feature: "transcripts", prefixes: ["/student/transcript", "/student/downloads"] },
  { feature: "exams", prefixes: ["/student/e-assessments", "/student/main-exams", "/take-assessment"] },
  { feature: "lms", prefixes: ["/student/learning", "/student/planner", "/student/announcements", "/student/courses"] },
  { feature: "meals", prefixes: ["/student/meals"] },
  { feature: "leave", prefixes: ["/student/leave"], readOnlyOpen: true },
  { feature: "council", prefixes: ["/student/council"], readOnlyOpen: true },
  { feature: "practicum", prefixes: ["/student/practicum"] },
  { feature: "registration", prefixes: ["/student/course-registration"], readOnlyOpen: true },
];
export const featureForPath = (path = "") => FEATURE_ROUTES.find((f) => f.prefixes.some((p) => path === p || path.startsWith(p + "/"))) || null;

export const FEATURE_LABELS = {
  results: "Results & report cards",
  transcripts: "Transcripts & documents",
  exams: "E-assessments & main exams",
  lms: "Online learning",
  meals: "Meal card",
  leave: "Leave-out requests",
  council: "Voting",
  practicum: "Practicum",
  registration: "Course registration",
};

let accessCache = { at: 0, value: null, promise: null };
/** Cached 30 s; `force` refetches (after a payment, or when a 402 arrives). */
export async function getFeeAccess({ force = false } = {}) {
  if (!force && accessCache.value && Date.now() - accessCache.at < 30000) return accessCache.value;
  if (!force && accessCache.promise) return accessCache.promise;
  accessCache.promise = API.get(`${FEES_BASE}/me/access`)
    .then((r) => {
      accessCache = { at: Date.now(), value: r.data, promise: null };
      return r.data;
    })
    .catch(() => {
      accessCache.promise = null;
      return { locked: false, features: [] }; // never lock the UI because the check failed
    });
  return accessCache.promise;
}
export const clearFeeAccessCache = () => { accessCache = { at: 0, value: null, promise: null }; };

export const FEES_LOCKED_EVENT = "fees:locked";

/** Call once with the axios instance (e.g. in api.js): turns a 402 FEES_LOCKED from any guarded
    route into a window event the gate listens for. The original error still reaches the caller. */
export function installFeeLockInterceptor(axiosInstance) {
  if (!axiosInstance?.interceptors || axiosInstance.__feeLockInstalled) return;
  axiosInstance.__feeLockInstalled = true;
  axiosInstance.interceptors.response.use(
    (r) => r,
    (error) => {
      // A background prefetch (see utils/routePrefetch.js) hitting a paused feature is not the student
      // opening it — stay silent, the gate shows only when they actually go there.
      if (error?.config?.prefetch) return Promise.reject(error);
      const d = error?.response?.data;
      if (error?.response?.status === 402 && d && d.code === "FEES_LOCKED") {
        clearFeeAccessCache();
        try { window.dispatchEvent(new CustomEvent(FEES_LOCKED_EVENT, { detail: d })); } catch { /* old browsers */ }
      }
      return Promise.reject(error);
    }
  );
}
