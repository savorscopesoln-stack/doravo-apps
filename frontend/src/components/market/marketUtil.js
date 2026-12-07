import { useEffect, useState } from "react";
import { BASE_URL } from "../../api";

/* Doravo Contributors Marketplace (update 33) — plain helpers shared by the shop, studio and desk. */
export const money = (n) => `KSh ${Number(n || 0).toLocaleString("en-KE", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
export const fmtDate = (v) => (v ? new Date(v).toLocaleDateString("en-KE", { day: "numeric", month: "short", year: "numeric" }) : "—");
export const fmtDateTime = (v) => (v ? new Date(v).toLocaleString("en-KE", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "—");
export const imgUrl = (name) => `${BASE_URL}/market/img/${encodeURIComponent(name)}`;
export const errText = (e, fallback = "Something went wrong. Try again.") => {
  const d = e && e.response && e.response.data;
  if (d && Array.isArray(d.problems) && d.problems.length > 1) return `${d.message} (+${d.problems.length - 1} more)`;
  return (d && d.message) || (e && e.response ? fallback : "No connection to the server. Check your internet and try again.");
};
export const durationText = (min) => {
  const m = Number(min) || 0; if (!m) return "";
  const h = Math.floor(m / 60), r = m % 60;
  return [h ? `${h} hr${h > 1 ? "s" : ""}` : "", r ? `${r} min` : ""].filter(Boolean).join(" ");
};

const filenameFrom = (disposition, fallback) => {
  const m = /filename\*=UTF-8''([^;]+)|filename="?([^";]+)"?/i.exec(disposition || "");
  try { return m ? decodeURIComponent(m[1] || m[2]) : fallback; } catch { return fallback; }
};
/* Download a file from the API (with the right login) and save it. */
export async function downloadFrom(api, url, fallbackName) {
  const res = await api.get(url, { responseType: "blob", timeout: 120000 });
  const name = filenameFrom(res.headers && res.headers["content-disposition"], fallbackName);
  const href = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = href; a.download = name; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 30000);
}
export async function blobError(e) {
  const d = e && e.response && e.response.data;
  if (d instanceof Blob) { try { return JSON.parse(await d.text()).message || "Could not download."; } catch { return "Could not download."; } }
  return errText(e, "Could not download.");
}

/* Meta (curricula, types, categories, limits, settings) from /market/public/meta. */
export function useMarketMeta(api) {
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let live = true;
    api.get("/market/public/meta").then((r) => { if (live) setMeta(r.data); }).catch((e) => { if (live) setError(errText(e)); });
    return () => { live = false; };
  }, [api]);
  return { meta, error };
}

