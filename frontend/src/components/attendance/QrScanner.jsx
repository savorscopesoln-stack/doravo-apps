/* Camera QR scanner for the student check-in page.
   Uses the browser's BarcodeDetector where it exists (Chrome on Android) and the small jsQR
   library elsewhere (iPhone Safari), loaded only when needed. Calls onResult(text) once. */
import React, { useEffect, useRef, useState } from "react";
import { CameraOff, RefreshCw } from "lucide-react";
import { Button } from "../dashboard/DashboardKit";
import { cameraError } from "../../utils/attendanceCheckin";

const CSS = `
.qs { display: grid; gap: 12px; font-family: 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.qs-view { position: relative; width: 100%; max-height: 62vh; aspect-ratio: 3 / 4; border-radius: 14px; overflow: hidden; background: #0B0F19; }
.qs-view video { width: 100%; height: 100%; object-fit: cover; display: block; }
.qs-frame { position: absolute; left: 50%; top: 50%; width: min(64%, 260px); aspect-ratio: 1; transform: translate(-50%, -50%); border-radius: 18px; box-shadow: 0 0 0 2000px rgba(11, 15, 25, 0.45); outline: 2px solid #FFFFFF; outline-offset: 0; }
.qs-hint { position: absolute; left: 0; right: 0; bottom: 14px; text-align: center; color: #FFFFFF; font-size: 13px; font-weight: 500; }
.qs-off { display: grid; place-items: center; gap: 10px; text-align: center; padding: 28px 18px; border: 1px solid var(--border); border-radius: 14px; background: var(--card); color: var(--text-secondary); font-size: 13.5px; }
.qs-off svg { color: var(--text-muted); }
`;

export default function QrScanner({ onResult, hint = "Point at the code on the classroom screen" }) {
  const videoRef = useRef(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const doneRef = useRef(false);

  useEffect(() => {
    let stream = null;
    let raf = 0;
    let stopped = false;
    let last = 0;
    let detector = null;
    let jsQR = null;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    doneRef.current = false;
    setError("");

    const finish = (text) => {
      if (doneRef.current || !text) return;
      doneRef.current = true;
      try { navigator.vibrate && navigator.vibrate(60); } catch { /* not supported */ }
      onResult(text);
    };

    const tick = async (t) => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      const v = videoRef.current;
      if (!v || v.readyState < 2 || t - last < 140 || doneRef.current) return;
      last = t;
      try {
        if (detector) {
          const codes = await detector.detect(v);
          if (codes && codes[0]) finish(codes[0].rawValue);
        } else if (jsQR) {
          const w = Math.min(640, v.videoWidth);
          const h = Math.round((v.videoHeight / v.videoWidth) * w);
          canvas.width = w;
          canvas.height = h;
          ctx.drawImage(v, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const code = jsQR(img.data, w, h, { inversionAttempts: "dontInvert" });
          if (code && code.data) finish(code.data);
        }
      } catch { /* keep scanning */ }
    };

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no camera"), { name: "NotFoundError" });
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
        if (stopped) { stream.getTracks().forEach((tr) => tr.stop()); return; }
        const v = videoRef.current;
        v.srcObject = stream;
        v.setAttribute("playsinline", "true");
        await v.play().catch(() => {});
        if ("BarcodeDetector" in window) {
          try {
            const formats = await window.BarcodeDetector.getSupportedFormats?.();
            if (!formats || formats.includes("qr_code")) detector = new window.BarcodeDetector({ formats: ["qr_code"] });
          } catch { detector = null; }
        }
        if (!detector) jsQR = (await import("jsqr")).default;
        raf = requestAnimationFrame(tick);
      } catch (e) {
        if (!stopped) setError(cameraError(e));
      }
    })();

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      if (stream) stream.getTracks().forEach((tr) => tr.stop());
    };
  }, [attempt, onResult]);

  return (
    <div className="qs">
      <style>{CSS}</style>
      {error ? (
        <div className="qs-off" role="alert">
          <CameraOff size={26} />
          <span>{error}</span>
          <Button size="sm" Icon={RefreshCw} onClick={() => setAttempt((a) => a + 1)}>Try again</Button>
          <span className="dc-muted" style={{ fontSize: 12.5 }}>You can also open your phone's camera app, point it at the code and tap the link.</span>
        </div>
      ) : (
        <div className="qs-view">
          <video ref={videoRef} muted playsInline aria-label="Camera view for scanning the class code" />
          <div className="qs-frame" aria-hidden="true" />
          <div className="qs-hint">{hint}</div>
        </div>
      )}
    </div>
  );
}
