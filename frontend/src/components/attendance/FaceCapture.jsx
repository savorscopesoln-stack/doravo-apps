/* Live face photo for check-in (front camera only — no gallery upload, so the photo is taken now).
   Shows an oval guide, checks the picture is not too dark, and (where the browser supports the
   FaceDetector API) that a face is in frame. onCapture(blob) receives a JPEG of at most 480 px. */
import React, { useEffect, useRef, useState } from "react";
import { Camera, CameraOff, RefreshCw, RotateCcw, Check } from "lucide-react";
import { Button } from "../dashboard/DashboardKit";
import { cameraError, frameToJpeg } from "../../utils/attendanceCheckin";

const CSS = `
.fc { display: grid; gap: 12px; font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.fc-view { position: relative; width: 100%; max-height: 62vh; aspect-ratio: 3 / 4; border-radius: 14px; overflow: hidden; background: #0B0F19; }
.fc-view video, .fc-view img { width: 100%; height: 100%; object-fit: cover; display: block; }
.fc-view video { transform: scaleX(-1); }
.fc-oval { position: absolute; left: 50%; top: 46%; width: min(62%, 250px); aspect-ratio: 3 / 4; transform: translate(-50%, -50%); border-radius: 50%; box-shadow: 0 0 0 2000px rgba(11, 15, 25, 0.5); outline: 2px solid #FFFFFF; }
.fc-hint { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; color: #FFFFFF; font-size: 13px; font-weight: 500; padding: 0 12px; }
.fc-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.fc-actions .dc-btn { flex: 1 1 140px; justify-content: center; }
.fc-off { display: grid; place-items: center; gap: 10px; text-align: center; padding: 28px 18px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); color: var(--text-secondary); font-size: 13.5px; }
.fc-off svg { color: var(--text-muted); }
`;

function brightness(video) {
  try {
    const c = document.createElement("canvas");
    c.width = 48; c.height = 64;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(video, 0, 0, 48, 64);
    const d = g.getImageData(0, 0, 48, 64).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    return sum / (d.length / 4);
  } catch { return 128; }
}

export default function FaceCapture({ onCapture, busy, submitLabel = "Use this photo" }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [shot, setShot] = useState(null); // { blob, url }
  const [hint, setHint] = useState("Fit your face inside the oval");
  const [taking, setTaking] = useState(false);

  useEffect(() => {
    if (shot) return undefined;
    let stopped = false;
    setError("");
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no camera"), { name: "NotFoundError" });
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } }, audio: false });
        if (stopped) { s.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = s;
        const v = videoRef.current;
        v.srcObject = s;
        await v.play().catch(() => {});
      } catch (e) {
        if (!stopped) setError(cameraError(e));
      }
    })();
    return () => {
      stopped = true;
      if (streamRef.current) { streamRef.current.getTracks().forEach((t) => t.stop()); streamRef.current = null; }
    };
  }, [attempt, shot]);

  useEffect(() => () => { if (shot) URL.revokeObjectURL(shot.url); }, [shot]);

  const take = async () => {
    const v = videoRef.current;
    if (!v || v.readyState < 2) return;
    setTaking(true);
    try {
      if (brightness(v) < 45) { setHint("Too dark. Face a light or a window and try again."); return; }
      if ("FaceDetector" in window) {
        try {
          const faces = await new window.FaceDetector({ fastMode: true, maxDetectedFaces: 3 }).detect(v);
          if (!faces.length) { setHint("No face found. Hold the phone at eye level, face inside the oval."); return; }
          if (faces.length > 1) { setHint("Only you should be in the photo."); return; }
        } catch { /* detector not usable; the teacher still sees the photo */ }
      }
      const blob = await frameToJpeg(v, { maxW: 480, quality: 0.8, mirror: true });
      if (!blob) { setHint("The photo could not be taken. Try again."); return; }
      setShot({ blob, url: URL.createObjectURL(blob) });
      setHint("Fit your face inside the oval");
    } finally {
      setTaking(false);
    }
  };

  if (error) {
    return (
      <div className="fc">
        <style>{CSS}</style>
        <div className="fc-off" role="alert">
          <CameraOff size={26} />
          <span>{error}</span>
          <Button size="sm" Icon={RefreshCw} onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
        </div>
      </div>
    );
  }

  return (
    <div className="fc">
      <style>{CSS}</style>
      <div className="fc-view">
        {shot ? (
          <img src={shot.url} alt="Your check-in photo" />
        ) : (
          <>
            <video ref={videoRef} muted playsInline aria-label="Front camera" />
            <div className="fc-oval" aria-hidden="true" />
            <div className="fc-hint" aria-live="polite">{hint}</div>
          </>
        )}
      </div>
      <div className="fc-actions">
        {shot ? (
          <>
            <Button Icon={RotateCcw} onClick={() => setShot(null)} disabled={busy}>Retake</Button>
            <Button variant="primary" Icon={Check} loading={busy} onClick={() => onCapture(shot.blob)}>{submitLabel}</Button>
          </>
        ) : (
          <Button variant="primary" Icon={Camera} loading={taking} onClick={take}>Take photo</Button>
        )}
      </div>
    </div>
  );
}
