/* =========================================================
   profilePhoto — the signed-in person's own photo for the avatar (update 32)

   The sidebar and top bar of every portal show the person's profile photo
   instead of their initials (initials stay as the fallback when there is no
   photo, or it cannot load).

   • The photo URL comes with the sign-in (user.photoUrl) and is refreshed
     once per page load from GET /api/me/photo, so a photo the office added
     later (admissions, passport step) shows without signing in again.
   • A tiny 96 px copy is kept in this device's storage ("dv:me-photo") so
     the face appears at once on every load, even offline in the apps.
     It is removed at sign-out with everything else (utils/deviceKeep.js
     does not keep it).
   • Uploading a new photo on a Profile page calls setMyPhoto(), and every
     avatar on the screen changes immediately.
========================================================= */
import { useEffect, useState } from "react";
import API, { resolvePhotoUrl } from "../api";

export const THUMB_KEY = "dv:me-photo";
const EVT = "doravo:me-photo";
const THUMB_PX = 96;
const MAX_THUMB_CHARS = 40000;

const store = () => { try { return typeof localStorage !== "undefined" ? localStorage : null; } catch { return null; } };
function readUser(ls = store()) { try { return JSON.parse(ls?.getItem("user") || "null"); } catch { return null; } }

/* { url, thumb }: url = full photo address (or null), thumb = data: copy for this same url (or null). */
export function readMyPhoto(ls = store(), resolve = resolvePhotoUrl) {
  const u = readUser(ls);
  const url = u && u.photoUrl ? resolve(u.photoUrl) : null;
  let thumb = null;
  if (url) {
    try {
      const c = JSON.parse(ls?.getItem(THUMB_KEY) || "null");
      if (c && c.url === url && typeof c.thumb === "string" && c.thumb.startsWith("data:image/")) thumb = c.thumb;
    } catch { /* ignore */ }
  }
  return { url, thumb };
}

function announce() { try { window.dispatchEvent(new Event(EVT)); } catch { /* ignore */ } }

/* Save the person's new photo path (as the API returns it, e.g. "/uploads/x/photos/1.jpg"; null = removed). */
export function setMyPhoto(photoUrl, ls = store()) {
  if (!ls) return;
  const u = readUser(ls);
  if (u) {
    const next = photoUrl || null;
    if ((u.photoUrl || null) !== next) {
      try { ls.setItem("user", JSON.stringify({ ...u, photoUrl: next })); } catch { /* ignore */ }
    }
  }
  if (!photoUrl) { try { ls.removeItem(THUMB_KEY); } catch { /* ignore */ } }
  announce();
}

/* Square crop for a face: centred across, biased towards the top (heads sit high in portraits and passport photos). */
export function faceCrop(w, h) {
  const side = Math.min(w, h);
  return { sx: Math.round((w - side) / 2), sy: Math.round((h - side) * 0.25), side };
}

let thumbFor = null;
function makeThumb(url) {
  if (!url || thumbFor === url || typeof document === "undefined") return;
  thumbFor = url;
  const run = () => {
    const img = new Image();
    img.crossOrigin = "anonymous"; // /uploads answers with CORS headers, so the canvas stays readable
    img.decoding = "async";
    img.onload = () => {
      try {
        const { sx, sy, side } = faceCrop(img.naturalWidth, img.naturalHeight);
        if (!side) return;
        const c = document.createElement("canvas");
        c.width = THUMB_PX; c.height = THUMB_PX;
        const g = c.getContext("2d");
        g.imageSmoothingQuality = "high";
        g.drawImage(img, sx, sy, side, side, 0, 0, THUMB_PX, THUMB_PX);
        const data = c.toDataURL("image/jpeg", 0.82);
        if (data.length > MAX_THUMB_CHARS) return;
        if (readMyPhoto().url !== url) return; // the photo changed meanwhile
        store()?.setItem(THUMB_KEY, JSON.stringify({ url, thumb: data }));
        announce();
      } catch { /* a server without CORS: the full photo is still shown, just not kept */ }
    };
    img.onerror = () => { thumbFor = null; };
    img.src = url;
  };
  if (typeof window !== "undefined" && window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 4000 });
  else setTimeout(run, 1200);
}

let refreshed = false;
function refreshMyPhoto() {
  if (refreshed) return;
  const ls = store();
  if (!ls?.getItem("token") || !readUser(ls)) return;
  refreshed = true;
  API.get("/me/photo")
    .then((r) => {
      const p = r && r.data && Object.prototype.hasOwnProperty.call(r.data, "photoUrl") ? (r.data.photoUrl || null) : undefined;
      if (p === undefined) return;
      const u = readUser();
      if (u && (u.photoUrl || null) !== p) setMyPhoto(p);
    })
    .catch(() => { refreshed = false; }); // offline: try again on the next screen
}

/* React hook: { url, thumb } of the signed-in person, live. */
export function useMyPhoto() {
  const [photo, setPhoto] = useState(() => readMyPhoto());
  useEffect(() => {
    const update = () => setPhoto((prev) => {
      const next = readMyPhoto();
      return prev.url === next.url && prev.thumb === next.thumb ? prev : next;
    });
    const onStorage = (e) => { if (!e.key || e.key === "user" || e.key === THUMB_KEY) update(); };
    window.addEventListener(EVT, update);
    window.addEventListener("storage", onStorage);
    refreshMyPhoto();
    update();
    return () => { window.removeEventListener(EVT, update); window.removeEventListener("storage", onStorage); };
  }, []);
  useEffect(() => { if (photo.url && !photo.thumb) makeThumb(photo.url); }, [photo.url, photo.thumb]);
  return photo;
}
