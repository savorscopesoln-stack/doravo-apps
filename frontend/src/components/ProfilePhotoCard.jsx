import React, { useRef, useState } from "react";
import { Camera, Trash2, CheckCircle2, AlertTriangle, UserRound } from "lucide-react";
import API from "../api";
import { Panel, Button, Avatar } from "./dashboard/DashboardKit";
import { setMyPhoto, useMyPhoto } from "../utils/profilePhoto";

/* =========================================================================
   <ProfilePhotoCard name="…" /> — update 32. Office accounts (admin, module admin, sub-admins) add, replace
   or remove the photo shown in the sidebar and top bar instead of their initials.
   PUT / DELETE /api/me/photo. Students and teachers use the photo card on their own Profile page (the same
   photo goes on their ID card).
========================================================================= */
const CSS = `
.ppc-row { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; }
.ppc-text { flex: 1; min-width: 200px; }
.ppc-title { font-size: 13.5px; font-weight: 600; color: var(--text); }
.ppc-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; line-height: 1.5; }
.ppc-actions { display: flex; gap: 8px; flex-wrap: wrap; }
.ppc-msg { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; padding: 8px 12px; border-radius: 8px; }
.ppc-msg[data-tone='success'] { color: var(--success); background: var(--success-tint); }
.ppc-msg[data-tone='error'] { color: var(--destructive); background: var(--destructive-tint); }
`;

export default function ProfilePhotoCard({ name = "" }) {
  const photo = useMyPhoto();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null);

  const upload = async (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    setBusy("up"); setMsg(null);
    try {
      const fd = new FormData();
      fd.append("photo", file);
      const res = await API.put("/me/photo", fd, { headers: { "Content-Type": "multipart/form-data" } });
      setMyPhoto(res.data && res.data.photoUrl);
      setMsg({ tone: "success", text: "Photo saved. It now shows beside your name on every page." });
    } catch (err) {
      setMsg({ tone: "error", text: (err.response && err.response.data && err.response.data.message) || "The photo could not be uploaded." });
    } finally {
      setBusy("");
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const remove = async () => {
    setBusy("rm"); setMsg(null);
    try {
      await API.delete("/me/photo");
      setMyPhoto(null);
      setMsg({ tone: "success", text: "Photo removed. Your initials show instead." });
    } catch (err) {
      setMsg({ tone: "error", text: (err.response && err.response.data && err.response.data.message) || "The photo could not be removed." });
    } finally { setBusy(""); }
  };

  return (
    <Panel title="Profile photo" Icon={UserRound} aria-label="Profile photo" style={{ marginTop: 20 }}>
      <style>{CSS}</style>
      <div className="ppc-row">
        <Avatar name={name} photo={photo.url} thumb={photo.thumb} size={64} />
        <div className="ppc-text">
          <div className="ppc-title">{photo.url ? "Your photo" : "No photo yet"}</div>
          <div className="ppc-sub">Shown beside your name in the menu and top bar, on the website and in the Doravo apps. JPG, PNG or WebP, up to 5 MB. A clear photo of your face works best.</div>
        </div>
        <div className="ppc-actions">
          <Button size="sm" Icon={Camera} loading={busy === "up"} disabled={!!busy} onClick={() => fileRef.current && fileRef.current.click()}>
            {photo.url ? "Replace" : "Upload"}
          </Button>
          {photo.url && (
            <Button size="sm" variant="ghost" Icon={Trash2} loading={busy === "rm"} disabled={!!busy} onClick={remove}>Remove</Button>
          )}
          <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }} onChange={upload} aria-label="Profile photo file" />
        </div>
      </div>
      {msg && (
        <div className="ppc-msg" data-tone={msg.tone} role="status">
          {msg.tone === "success" ? <CheckCircle2 size={15} /> : <AlertTriangle size={15} />}{msg.text}
        </div>
      )}
    </Panel>
  );
}
