"use strict";
const crypto = require("crypto");
const DEFAULT_URL = "https://www.doravocore.co.ke/take-assessment";
const DEFAULTS = { school: "", startUrl: DEFAULT_URL, apiUrl: "", lanUrl: "", lanCertSha256: "", allowedSites: [], fullscreen: true, blockInternet: false, reload: true, clock: true, spellcheck: false, clipboard: false, camera: true, microphone: false, quitHash: "", autoStart: false };
const hash = (v) => crypto.createHash("sha256").update(String(v || ""), "utf8").digest("hex");
function url(value, { lan = false } = {}) {
  const s = String(value || "").trim(); if (!s) return "";
  let u; try { u = new URL(s); } catch { throw new Error("Enter a complete website address, including https://."); }
  if (u.username || u.password || u.hash) throw new Error("Website addresses cannot contain credentials or a # fragment.");
  if (u.protocol !== "https:" && !(lan && u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1" || isPrivate(u.hostname)))) throw new Error(lan ? "Use HTTPS for a school server, or HTTP only on a private LAN address." : "Use an HTTPS website address.");
  return u.href.replace(/\/$/, "");
}
function isPrivate(host) { if (host === "localhost") return true; if (/^127\./.test(host) || /^10\./.test(host) || /^192\.168\./.test(host)) return true; const m = /^172\.(\d+)\./.exec(host); return !!m && Number(m[1]) >= 16 && Number(m[1]) <= 31; }
function origin(value) { try { return new URL(value).origin; } catch { return ""; } }
function apiBase(config) { if (config.lanUrl && config.blockInternet) return `${origin(config.lanUrl)}/api`; if (config.apiUrl) return config.apiUrl.replace(/\/$/, ""); try { const u = new URL(config.startUrl); return `${u.origin}/api`; } catch { return ""; } }
function site(value) {
  const s = String(value || "").trim(); if (!s) return "";
  let u; try { u = new URL(s.includes("://") ? s : `https://${s}`); } catch { throw new Error(`Invalid allowed site: ${s}`); }
  if (u.username || u.password || u.hash || u.search || !["https:", "http:"].includes(u.protocol) || !u.hostname) throw new Error(`Invalid allowed site: ${s}`);
  if (u.protocol === "http:" && !isPrivate(u.hostname)) throw new Error("Extra sites must use HTTPS unless they are private LAN addresses.");
  return u.origin;
}
function normalize(value = {}) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("The kiosk configuration must be a JSON object.");
  const c = { ...DEFAULTS };
  c.school = String(value.school || "").trim().slice(0, 120);
  c.startUrl = url(value.startUrl || DEFAULT_URL);
  c.apiUrl = url(value.apiUrl || "", { lan: true });
  c.lanUrl = url(value.lanUrl || "", { lan: true });
  c.lanCertSha256 = String(value.lanCertSha256 || "").replace(/[^a-f0-9]/gi, "").toLowerCase();
  if (c.lanCertSha256 && c.lanCertSha256.length !== 64) throw new Error("The LAN certificate fingerprint must be 64 hexadecimal characters.");
  if (c.apiUrl && !new URL(c.apiUrl).pathname.endsWith("/api")) throw new Error("The API address must end in /api.");
  const list = Array.isArray(value.allowedSites) ? value.allowedSites : String(value.allowedSites || "").split(/[\n,;]+/);
  c.allowedSites = [...new Set(list.map(site).filter(Boolean))]; if (c.allowedSites.length > 20) throw new Error("Use at most 20 extra sites.");
  for (const k of ["fullscreen", "blockInternet", "reload", "clock", "spellcheck", "clipboard", "camera", "microphone", "autoStart"]) if (value[k] !== undefined) { if (typeof value[k] !== "boolean") throw new Error(`${k} must be true or false.`); c[k] = value[k]; }
  if (value.quitHash && !/^[a-f0-9]{64}$/i.test(String(value.quitHash))) throw new Error("The quit password hash must be 64 hexadecimal characters.");
  c.quitHash = String(value.quitHash || "").toLowerCase();
  if (value.quitPassword !== undefined && value.quitPassword !== "") { const p = String(value.quitPassword); if (p.length < 4 || p.length > 64) throw new Error("The quit password must contain 4 to 64 characters."); c.quitHash = hash(p); }
  return c;
}
function allowed(raw, c) {
  if (!raw) return false;
  let u; try { u = new URL(raw); } catch { return false; }
  if (["blob:", "data:"].includes(u.protocol)) return true;
  if (!["https:", "http:"].includes(u.protocol) || u.username || u.password) return false;
  const target = u.origin.toLowerCase();
  if (c.blockInternet) { const known = c.lanUrl ? [origin(c.lanUrl)] : [origin(c.startUrl), origin(c.apiUrl)]; return [...known, ...c.allowedSites].filter(Boolean).some((s) => s.toLowerCase() === target); }
  const known = [origin(c.startUrl), origin(c.apiUrl), origin(c.lanUrl), ...c.allowedSites].filter(Boolean).map((s) => s.toLowerCase());
  if (known.includes(target)) return true;
  if (u.protocol === "https:" && /(^|\.)doravocore\.co\.ke$/i.test(u.hostname)) return true;
  if (u.protocol === "https:" && /(^|\.)doravo\.co\.ke$/i.test(u.hostname)) return true;
  if (u.protocol === "https:" && ["fonts.googleapis.com", "fonts.gstatic.com"].includes(u.hostname)) return true;
  return false;
}
function matchesQuit(password, c) { return !!c.quitHash && hash(password) === c.quitHash; }
module.exports = { DEFAULT_URL, DEFAULTS, hash, url, isPrivate, origin, apiBase, site, normalize, allowed, matchesQuit };
