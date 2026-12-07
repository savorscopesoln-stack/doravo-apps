/* Live Classes (update 35) — shared helpers for the classroom, the teacher's manager and the learner portal.
   The classroom talks over LiveKit's data channel with small JSON messages (see MSG below).
   Big messages (a whiteboard handed to a latecomer) are cut into chunks under 12 KB. */
import axios from "axios";
import { BASE_URL } from "../../api";

export const LEARNER_KEY = "live_learner_token";
export const CREATOR_KEY = "mkt_token"; // the Doravo creator account (same login as the marketplace)

const readKey = (k) => { try { return localStorage.getItem(k) || ""; } catch { return ""; } };
/* An axios instance that sends a separate (non-school) login. onLogout runs on a 401. */
export function tokenApi(key, onLogout) {
  const a = axios.create({ baseURL: BASE_URL, timeout: 60000 });
  a.interceptors.request.use((cfg) => { const t = readKey(key); if (t) cfg.headers.Authorization = `Bearer ${t}`; return cfg; });
  a.interceptors.response.use((r) => r, (e) => {
    const url = String(e?.config?.url || "");
    if (e?.response?.status === 401 && readKey(key) && !url.includes("/public/")) { try { localStorage.removeItem(key); } catch { /* ignore */ } if (onLogout) onLogout(); }
    return Promise.reject(e);
  });
  return a;
}
export const hasToken = (key) => !!readKey(key);
export const saveToken = (key, t) => { try { localStorage.setItem(key, t); } catch { /* ignore */ } };
export const dropToken = (key) => { try { localStorage.removeItem(key); } catch { /* ignore */ } };

export const money = (n) => `KSh ${Number(n || 0).toLocaleString("en-KE", { maximumFractionDigits: 2 })}`;
export const errText = (e, fallback = "Something went wrong. Try again.") => {
  const d = e?.response?.data;
  if (d && typeof d.message === "string" && d.message) return d.message;
  if (e?.code === "ECONNABORTED") return "The server took too long. Check your internet and try again.";
  if (!e?.response) return "No connection to Doravo. Check your internet.";
  return fallback;
};
export const fmtWhen = (v) => (v ? new Date(v).toLocaleString("en-KE", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "—");
export const fmtDay = (v) => (v ? new Date(v).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtClock = (sec) => { const s = Math.max(0, Math.floor(sec)); const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60; return `${h ? `${h}:` : ""}${String(m).padStart(h ? 2 : 1, "0")}:${String(r).padStart(2, "0")}`; };
export const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
export function untilText(v, now = Date.now()) {
  if (!v) return "";
  const ms = new Date(v).getTime() - now;
  if (ms <= 0) return "now";
  const m = Math.round(ms / 60000);
  if (m < 60) return `in ${m} min`;
  const h = Math.round(m / 60);
  if (h < 36) return `in ${h} h`;
  return `in ${Math.round(h / 24)} days`;
}
/* datetime-local value for "now + minutes", in the browser's time zone */
export function localInput(d) {
  const x = new Date(d); x.setSeconds(0, 0);
  const p = (n) => String(n).padStart(2, "0");
  return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`;
}
export const BILLING_LABEL = { once: "One payment", monthly: "Monthly", session: "Per lesson" };
export const SUBJECTS = ["Mathematics", "English", "Kiswahili", "Biology", "Chemistry", "Physics", "Integrated Science", "Geography", "History", "CRE", "IRE", "Business Studies",
  "Agriculture", "Computer Studies", "Home Science", "French", "German", "Music", "Art & Design", "Pre-Technical Studies", "Creative Arts", "Social Studies", "Coding", "Other"];

/* ---------------- classroom messages ----------------
   chat {id, text, q}  pin {id}  hand {up}  react {e}  stage {mode, noteId, page}
   draw {k, id, c, w, e, p[]}  undo {k, id}  clear {k}  poll {poll}  vote {id, choice}
   speak {to, allowed}  settings {chat, draw}  state {...}  end {}  hello {}            */
export const TOPIC = "dv";
const enc = new TextEncoder();
const dec = new TextDecoder();
const CHUNK = 12000;
let seq = 0;
export const uid = () => `${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

/* -> array of Uint8Array packets */
export function encodeMsg(obj) {
  const txt = JSON.stringify(obj);
  if (txt.length <= CHUNK) return [enc.encode(txt)];
  const id = uid();
  const n = Math.ceil(txt.length / CHUNK);
  return Array.from({ length: n }, (_, i) => enc.encode(JSON.stringify({ t: "chunk", id, i, n, d: txt.slice(i * CHUNK, (i + 1) * CHUNK) })));
}
/* A decoder that reassembles chunks. Returns the message or null (still waiting / bad). */
export function makeDecoder() {
  const parts = new Map();
  return (bytes) => {
    let m;
    try { m = JSON.parse(dec.decode(bytes)); } catch { return null; }
    if (!m || typeof m !== "object") return null;
    if (m.t !== "chunk") return m;
    const cur = parts.get(m.id) || { n: m.n, got: 0, list: [] };
    if (!cur.list[m.i]) { cur.list[m.i] = m.d; cur.got += 1; }
    parts.set(m.id, cur);
    if (parts.size > 50) parts.delete(parts.keys().next().value);
    if (cur.got < cur.n) return null;
    parts.delete(m.id);
    try { return JSON.parse(cur.list.join("")); } catch { return null; }
  };
}

/* Boards: one per blank board, one per note page (the annotations sit on top of the page). */
export const boardKey = (stage) => (stage?.mode === "note" && stage.noteId ? `n${stage.noteId}p${stage.page || 1}` : `b${stage?.board || 1}`);
export const boardLabel = (key, notes = []) => {
  const m = /^n(\d+)p(\d+)$/.exec(key || "");
  if (m) { const n = notes.find((x) => x.id === Number(m[1])); return `${n ? n.name : "Notes"} — page ${m[2]}`; }
  return `Whiteboard ${String(key || "b1").slice(1)}`;
};
export const REACTIONS = ["👏", "👍", "❤️", "😂", "🎉", "🤔"];
export const PEN_COLORS = ["#111111", "#8B1E2D", "#1D4ED8", "#047857", "#B45309", "#7C3AED", "#ffffff"];

export const roleText = { host: "Teacher", member: "Student", observer: "Observer" };
export function personKind(p) {
  try { return JSON.parse(p?.metadata || "{}").role || "member"; } catch { return "member"; }
}
