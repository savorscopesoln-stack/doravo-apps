import React, { useCallback, useEffect, useRef, useState } from "react";
import { Camera, ImageUp, Aperture, AlertTriangle, Check, UserSquare2, RefreshCw, X } from "lucide-react";
import API from "../api";
import { useDashboardStyles, Button } from "./dashboard/DashboardKit";

/* =========================================================================
   PASSPORT PHOTO STEP

   Shown on /report-download (right after the username is checked) and on
   report links (/r/…) when the student has no photo on file. The student can
   pick a photo from the device, take one with the phone camera, or use the
   live camera on a computer — and it is saved straight away (POST
   /report-access/photo), after which the download unlocks.

   Was: emoji on the three buttons, a loud amber box, hard-coded red errors,
   hand-styled buttons and a 2px dashed frame.
   Now: the dashboard card — icon + title, the requirement as the kit's
   tinted warning note, the photo rules as a short checklist, a passport-
   shaped preview (1px dashed outline + person icon until a photo is
   chosen, then the photo with a "Ready to save" chip), lucide buttons
   (Upload photo · Use camera · Take photo), a face guide over the live
   camera, kit error alert, and a full-width primary "Save photo & continue"
   with a spinner. The camera, JPEG shrink, 5 MB check and upload are unchanged.

   Props (unchanged):
     name      – student's name (for the greeting)
     token     – Bearer token for the upload (step-up token or report session)
     onDone    – called with the server's "ready" response once the photo is saved
     onExpired – called when the token timed out (go back to the username step)
     onCancel  – optional "Not you? Start over"
========================================================================= */

const CSS = `
.pps { width: min(460px, 100%); box-sizing: border-box; margin: 0 auto; background: var(--card); color: var(--text); border: 1px solid var(--border);
  border-radius: var(--radius); box-shadow: var(--shadow-sm); padding: 28px 26px; font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; animation: dcRise .4s var(--ease, ease) both; }
@media (max-width: 480px) { .pps { padding: 22px 18px; } }
.pps-head { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; }
.pps-icon { display: grid; place-items: center; width: 40px; height: 40px; border-radius: 11px; background: var(--primary-tint); color: var(--primary); flex-shrink: 0; }
.pps-title { margin: 0; font-size: 18px; font-weight: 600; letter-spacing: -0.01em; }
.pps-sub { margin: 2px 0 0; font-size: 13.5px; color: var(--text-secondary); }
.pps-warn { display: flex; gap: 10px; align-items: flex-start; padding: 11px 13px; border-radius: var(--radius-sm); font-size: 13.5px; line-height: 1.5;
  background: var(--warning-tint); border: 1px solid color-mix(in srgb, var(--warning) 35%, transparent); color: var(--text); }
.pps-warn svg { color: var(--warning); flex-shrink: 0; margin-top: 2px; }
.pps-tips { list-style: none; margin: 14px 0 18px; padding: 0; display: grid; gap: 6px; }
.pps-tips li { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; line-height: 1.5; color: var(--text-secondary); }
.pps-tips svg { color: var(--success); flex-shrink: 0; margin-top: 3px; }
.pps-frame { position: relative; width: 150px; height: 188px; margin: 0 auto 16px; border-radius: 10px; border: 1px dashed var(--border-strong, var(--border));
  background: var(--hover); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; overflow: hidden;
  color: var(--text-muted); font-size: 12px; text-align: center; }
.pps-frame.has-photo { border-style: solid; border-color: var(--border); background: #000; }
.pps-frame img { width: 100%; height: 100%; object-fit: cover; }
.pps-ready { position: absolute; left: 8px; bottom: 8px; display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: 999px;
  background: var(--success-tint); color: var(--success); font-size: 11px; font-weight: 600; border: 1px solid color-mix(in srgb, var(--success) 35%, transparent); }
.pps-row { display: flex; gap: 10px; margin-bottom: 10px; }
.pps-row .dc-btn { flex: 1; justify-content: center; height: 42px; }
.pps-save { width: 100%; justify-content: center; height: 44px; }
.pps-cam { position: relative; margin-bottom: 12px; border-radius: 12px; overflow: hidden; background: #000; }
.pps-cam video { display: block; width: 100%; transform: scaleX(-1); }
.pps-guide { position: absolute; left: 50%; top: 46%; width: 46%; aspect-ratio: 3 / 4; transform: translate(-50%, -50%); border: 2px dashed rgba(255,255,255,.75);
  border-radius: 50% / 42%; pointer-events: none; }
.pps-cam-hint { position: absolute; left: 0; right: 0; bottom: 10px; text-align: center; font-size: 12px; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.6); pointer-events: none; }
.pps-links { display: flex; justify-content: center; margin-top: 10px; }
`;

const MAX_SIDE = 1200;

/* Shrinks big phone photos (and converts HEIC-like formats the browser can decode) to a JPEG so the
   upload is small and always within the server's 5MB limit. Falls back to the original file. */
const toJpeg = (fileOrBlob) =>
  new Promise((resolve) => {
    try {
      const url = URL.createObjectURL(fileOrBlob);
      const img = new Image();
      img.onload = () => {
        const ratio = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * ratio);
        canvas.height = Math.round(img.height * ratio);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        URL.revokeObjectURL(url);
        canvas.toBlob((b) => resolve(b || fileOrBlob), "image/jpeg", 0.9);
      };
      img.onerror = () => { URL.revokeObjectURL(url); resolve(fileOrBlob); };
      img.src = url;
    } catch {
      resolve(fileOrBlob);
    }
  });

export default function PassportPhotoStep({ name, token, onDone, onExpired, onCancel }) {
  useDashboardStyles();
  const [blob, setBlob] = useState(null);       // the photo waiting to be uploaded
  const [preview, setPreview] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [camOpen, setCamOpen] = useState(false);
  const fileRef = useRef(null);
  const phoneCamRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const canLiveCamera = typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia;

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCamOpen(false);
  }, []);

  useEffect(() => () => stopCamera(), [stopCamera]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const accept = async (file) => {
    setError("");
    if (!file) return;
    if (!/^image\//i.test(file.type || "image/")) { setError("Please choose an image file (a photo)."); return; }
    const jpeg = await toJpeg(file);
    if (jpeg.size > 5 * 1024 * 1024) { setError("That photo is too large. Please choose a smaller one."); return; }
    setBlob(jpeg);
    setPreview(URL.createObjectURL(jpeg));
  };

  const openCamera = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 1200 } }, audio: false });
      streamRef.current = stream;
      setCamOpen(true);
      requestAnimationFrame(() => {
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play().catch(() => {}); }
      });
    } catch {
      setError("We couldn't open the camera. Allow camera access, or choose a photo from your device instead.");
    }
  };

  const snap = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = v.videoWidth; canvas.height = v.videoHeight;
    canvas.getContext("2d").drawImage(v, 0, 0);
    canvas.toBlob(async (b) => {
      stopCamera();
      if (b) await accept(b);
    }, "image/jpeg", 0.92);
  };

  const upload = async () => {
    if (!blob) { setError("Choose a photo or take one with the camera first."); return; }
    setError("");
    try {
      setBusy(true);
      const fd = new FormData();
      fd.append("photo", blob, "passport.jpg");
      const { data } = await API.post("/report-access/photo", fd, {
        headers: { "Content-Type": "multipart/form-data", Authorization: `Bearer ${token}` },
      });
      onDone(data);
    } catch (err) {
      if (err?.response?.data?.expired && onExpired) { onExpired(); return; }
      setError(err?.response?.data?.message || "Could not save your photo. Check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const clear = () => { setBlob(null); setPreview(""); setError(""); };
  const useCamera = () => (canLiveCamera && !/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ? openCamera() : phoneCamRef.current?.click());

  return (
    <div className="pps">
      <style>{CSS}</style>
      <div className="pps-head">
        <span className="pps-icon"><UserSquare2 size={20} /></span>
        <div>
          <h1 className="pps-title">Upload your passport photo</h1>
          <p className="pps-sub">Hi {name || "student"}.</p>
        </div>
      </div>

      <div className="pps-warn" role="status">
        <AlertTriangle size={16} />
        <span>Please upload a clear, official passport photo to continue. Your report form and transcript need your photo.</span>
      </div>
      <ul className="pps-tips">
        <li><Check size={14} strokeWidth={2.4} />Face the camera straight on, with your whole face and shoulders in view.</li>
        <li><Check size={14} strokeWidth={2.4} />Plain light background, good light, no hat, no sunglasses, no filters.</li>
      </ul>

      {error && <div className="dc-alert" role="alert" style={{ marginBottom: 16 }}><AlertTriangle size={16} /><span>{error}</span></div>}

      {camOpen ? (
        <>
          <div className="pps-cam">
            <video ref={videoRef} playsInline muted />
            <span className="pps-guide" aria-hidden="true" />
            <span className="pps-cam-hint" aria-hidden="true">Fit your face inside the outline</span>
          </div>
          <div className="pps-row">
            <Button variant="primary" Icon={Aperture} onClick={snap}>Take photo</Button>
            <Button Icon={X} onClick={stopCamera}>Cancel</Button>
          </div>
        </>
      ) : (
        <>
          <div className={`pps-frame${preview ? " has-photo" : ""}`}>
            {preview ? (
              <>
                <img src={preview} alt="Your photo preview" />
                {blob && !busy && <span className="pps-ready"><Check size={11} strokeWidth={2.6} />Ready to save</span>}
              </>
            ) : (
              <>
                <UserSquare2 size={34} strokeWidth={1.5} aria-hidden="true" />
                <span>Photo preview</span>
              </>
            )}
          </div>

          {/* hidden pickers: the file picker, and the phone's own camera app (front camera) */}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/*" style={{ display: "none" }}
            onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={phoneCamRef} type="file" accept="image/*" capture="user" style={{ display: "none" }}
            onChange={(e) => { accept(e.target.files?.[0]); e.target.value = ""; }} />

          <div className="pps-row">
            <Button Icon={ImageUp} onClick={() => fileRef.current?.click()} disabled={busy}>Upload photo</Button>
            <Button Icon={Camera} onClick={useCamera} disabled={busy}>Use camera</Button>
          </div>

          <Button variant="primary" className="pps-save" loading={busy} onClick={upload} disabled={busy || !blob}>
            {busy ? "Saving…" : "Save photo & continue"}
          </Button>
          {blob && !busy && (
            <div className="pps-links">
              <Button size="sm" variant="ghost" Icon={RefreshCw} onClick={clear}>Choose a different photo</Button>
            </div>
          )}
        </>
      )}

      {onCancel && !camOpen && (
        <div className="pps-links" style={{ marginTop: 12 }}>
          <Button size="sm" variant="ghost" onClick={onCancel}>Not you? Start over</Button>
        </div>
      )}
    </div>
  );
}
