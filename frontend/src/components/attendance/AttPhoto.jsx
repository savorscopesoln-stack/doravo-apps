/* Private check-in face photo. Loaded with the signed-in token (never a public URL);
   after the retention period it shows "Deleted" — the attendance record itself stays. */
import React, { useEffect, useState } from "react";
import { ImageOff, UserRound } from "lucide-react";
import { loadPhoto } from "../../utils/attendanceCheckin";

const box = (w, h) => ({
  width: w, height: h, borderRadius: 8, overflow: "hidden", flex: "none", display: "grid", placeItems: "center",
  background: "var(--bg)", border: "1px solid var(--border)", color: "var(--text-muted)",
});

export default function AttPhoto({ checkinId, hasPhoto, removed, w = 40, h = 48, alt = "Check-in photo", label }) {
  const [src, setSrc] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    setSrc(null);
    setFailed(false);
    if (checkinId && hasPhoto) loadPhoto(checkinId).then((u) => live && setSrc(u)).catch(() => live && setFailed(true));
    return () => { live = false; };
  }, [checkinId, hasPhoto]);

  const num = typeof w === "number";
  if (src) return <img src={src} alt={alt} style={{ ...box(w, h), objectFit: "cover" }} />;
  const gone = removed || failed;
  return (
    <span style={box(w, h)} title={gone ? "Photo deleted after the retention period; the record is kept." : "No photo"} aria-label={gone ? "Photo deleted" : "No photo"}>
      {gone ? <ImageOff size={num ? Math.min(18, w / 2.4) : 20} /> : <UserRound size={num ? Math.min(18, w / 2.4) : 20} />}
      {label && (!num || w >= 90) && <span style={{ fontSize: 11 }}>{gone ? "Deleted" : "No photo"}</span>}
    </span>
  );
}
