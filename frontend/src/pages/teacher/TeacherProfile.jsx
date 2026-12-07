import React, { useState, useEffect, useRef } from "react";
import API, { resolvePhotoUrl } from "../../api";
import PasskeyCard from "../../components/PasskeyCard";
import { setMyPhoto } from "../../utils/profilePhoto";
import useSchoolSettings from "../../hooks/useSchoolSettings";
import { UserRound, KeyRound, CheckCircle2, AlertTriangle, Camera, IdCard } from "lucide-react";
import { Screen, PageHeader, Panel, Badge, Button } from "../../components/dashboard/DashboardKit";

const PR_CSS = `
.pr-top { display: grid; grid-template-columns: 260px minmax(0, 1fr); gap: 24px; align-items: start; }
.pr-id { border: 1px solid var(--border); border-radius: 12px; overflow: hidden; background: var(--card); }
.pr-id-head { background: var(--primary-solid, #8B1E2D); color: #fff; padding: 12px 16px; }
.pr-id-school { font-size: 13.5px; font-weight: 600; }
.pr-id-sub { font-size: 11.5px; opacity: .85; margin-top: 2px; }
.pr-id-body { padding: 16px; display: grid; justify-items: center; text-align: center; gap: 10px; }
.pr-id-photo { width: 96px; height: 116px; border-radius: 8px; border: 1px solid var(--border); background: var(--hover); object-fit: cover; display: grid; place-items: center; overflow: hidden; color: var(--text-muted); font-size: 34px; font-weight: 600; }
.pr-id-name { font-size: 15px; font-weight: 600; color: var(--text); }
.pr-id-rows { width: 100%; border-top: 1px solid var(--border); padding-top: 10px; display: grid; gap: 6px; text-align: left; }
.pr-id-row { display: flex; justify-content: space-between; gap: 12px; font-size: 12.5px; }
.pr-id-row span:first-child { color: var(--text-muted); }
.pr-id-row span:last-child { color: var(--text); font-weight: 500; text-align: right; min-width: 0; overflow-wrap: anywhere; }
.pr-id-foot { border-top: 1px solid var(--border); padding: 8px 16px; display: flex; justify-content: space-between; font-size: 11.5px; color: var(--text-muted); }
.pr-photo { display: flex; align-items: center; gap: 14px; padding: 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); margin-bottom: 16px; }
.pr-photo-thumb { width: 56px; height: 56px; border-radius: 50%; object-fit: cover; border: 1px solid var(--border); background: var(--hover); display: grid; place-items: center; flex: none; overflow: hidden; }
.pr-dl { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); border: 1px solid var(--border); border-radius: var(--radius-sm); margin: 0; }
.pr-dl > div { padding: 10px 14px; border-bottom: 1px solid var(--border); min-width: 0; }
.pr-dl > div:nth-child(odd) { border-right: 1px solid var(--border); }
.pr-dl > div:nth-last-child(-n+2) { border-bottom: 0; }
.pr-dl dt { font-size: 12px; color: var(--text-muted); }
.pr-dl dd { margin: 3px 0 0; font-size: 13.5px; font-weight: 500; color: var(--text); overflow-wrap: anywhere; }
.pr-stack { display: grid; gap: 16px; }
@media (max-width: 900px) { .pr-top { grid-template-columns: 1fr; } .pr-id { max-width: 320px; } }
@media (max-width: 560px) { .pr-dl { grid-template-columns: 1fr; } .pr-dl > div:nth-child(odd) { border-right: 0; } .pr-dl > div:nth-last-child(2) { border-bottom: 1px solid var(--border); } }
`;

const Msg = ({ tone, children }) => (
  <div className="dc-inline" data-tone={tone === "success" ? "success" : "danger"} role="status" style={{ marginTop: 0 }}>
    {tone === "success" ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
    <span>{children}</span>
  </div>
);

export default function TeacherProfile() {
  const storedUser = JSON.parse(localStorage.getItem("user") || "{}");
  const [user, setUser] = useState(storedUser);
  const { settings: schoolSettings } = useSchoolSettings();
  const schoolLabel = schoolSettings?.shortName || schoolSettings?.schoolName || "";
  const [loading, setLoading] = useState(true);

  const [oldPass, setOldPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [msg, setMsg] = useState("");
  const [msgTone, setMsgTone] = useState("success");
  const [saving, setSaving] = useState(false);

  // profile photo
  const [photoMsg, setPhotoMsg] = useState("");
  const [photoTone, setPhotoTone] = useState("success");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef(null);


  const issueYear = new Date().getFullYear();
  const expiryYear = issueYear + 1;

  // Refresh from the server on mount so photoUrl and every other
  // field reflects the latest data (localStorage's copy is only as
  // fresh as the last login).
  useEffect(() => {
    API.get("/teacher/profile")
      .then((res) => {
        setUser((u) => ({ ...u, ...res.data }));
      })
      .catch((err) => console.error(err))
      .finally(() => setLoading(false));
  }, []);

  const handlePhotoSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setPhotoMsg("");
      setUploadingPhoto(true);

      const fd = new FormData();
      fd.append("photo", file);

      const res = await API.put("/teacher/profile/photo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      const updatedUser = { ...user, photoUrl: res.data.photoUrl };
      setUser(updatedUser);
      localStorage.setItem("user", JSON.stringify(updatedUser));
      setMyPhoto(res.data.photoUrl); // update 32: the sidebar / top-bar avatar changes at once
      setPhotoTone("success");
      setPhotoMsg("Profile photo updated.");
    } catch (err) {
      console.error(err);
      setPhotoTone("error");
      setPhotoMsg(err.response?.data?.message || "The photo could not be uploaded.");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const changePassword = async () => {
    if (!oldPass || !newPass) {
      setMsgTone("error");
      setMsg("Enter your current and new password.");
      return;
    }

    try {
      setMsg("");
      setSaving(true);
      await API.put("/auth/change-password", {
        oldPassword: oldPass,
        newPassword: newPass,
      });

      setMsgTone("success");
      setMsg("Password updated.");
      setOldPass("");
      setNewPass("");
    } catch (err) {
      setMsgTone("error");
      setMsg(err.response?.data?.message || "The password could not be updated.");
    } finally {
      setSaving(false);
    }
  };

  const roleLabel = user.isClassTeacher ? "Class teacher" : "Subject teacher";
  const photoSrc = user.photoUrl ? resolvePhotoUrl(user.photoUrl) : null;
  const staffId = user.staffId || user.username;
  const record = [
    ["Name", user.name],
    ["Staff ID", staffId],
    ["Subject", user.subject],
    ["Position", roleLabel],
    ["Phone", user.phone],
    ["Role", user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : "Teacher"],
  ];

  return (
    <Screen>
      <style>{PR_CSS}</style>
      <PageHeader title="My profile" desc="Your staff record, ID card and sign-in security." Icon={UserRound} />

      <div className="dc-grid dc-grid-main">
        <Panel title="Account" Icon={IdCard} style={{ alignSelf: "start" }}>
          {loading ? (
            <p className="dc-muted" role="status" style={{ margin: 0, fontSize: 13.5 }}>Loading profile…</p>
          ) : (
            <div className="pr-top">
              <div className="pr-id" aria-label="Staff ID card">
                <div className="pr-id-head">
                  <div className="pr-id-school">{schoolLabel}</div>
                  <div className="pr-id-sub">Staff identification</div>
                </div>
                <div className="pr-id-body">
                  {photoSrc ? (
                    <img className="pr-id-photo" src={photoSrc} alt="Staff" />
                  ) : (
                    <div className="pr-id-photo" aria-hidden="true">{user.name?.charAt(0) || "T"}</div>
                  )}
                  <div className="pr-id-name">{user.name || "Teacher"}</div>
                  <Badge>{roleLabel}</Badge>
                  <div className="pr-id-rows">
                    <div className="pr-id-row"><span>Staff ID</span><span>{staffId || "N/A"}</span></div>
                    <div className="pr-id-row"><span>Subject</span><span>{user.subject || "N/A"}</span></div>
                    <div className="pr-id-row"><span>Phone</span><span>{user.phone || "N/A"}</span></div>
                  </div>
                </div>
                <div className="pr-id-foot">
                  <span>Issued {issueYear}</span>
                  <span>Valid to {expiryYear}</span>
                </div>
              </div>

              <div style={{ minWidth: 0 }}>
                <div className="pr-photo">
                  <div className="pr-photo-thumb">
                    {photoSrc ? <img src={photoSrc} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : <UserRound size={24} color="var(--text-muted)" />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 600, color: "var(--text)" }}>Profile photo</div>
                    <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                      {photoSrc ? "Used on your staff ID. JPG, PNG or WebP." : "No photo yet. Your staff ID needs one."}
                    </div>
                  </div>
                  <Button size="sm" Icon={Camera} loading={uploadingPhoto} disabled={uploadingPhoto} onClick={() => fileInputRef.current?.click()}>
                    {photoSrc ? "Replace" : "Upload"}
                  </Button>
                  <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoSelect} style={{ display: "none" }} aria-label="Profile photo file" />
                </div>
                {photoMsg && <div style={{ margin: "-4px 0 16px" }}><Msg tone={photoTone}>{photoMsg}</Msg></div>}

                <dl className="pr-dl">
                  {record.map(([k, v]) => (
                    <div key={k}><dt>{k}</dt><dd>{v || "—"}</dd></div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </Panel>

        <Panel title="Change password" Icon={KeyRound} style={{ alignSelf: "start" }}>
          <div className="pr-stack">
            <div className="dc-field">
              <label className="dc-field-label" htmlFor="tp-old">Current password</label>
              <input id="tp-old" className="dc-input" type="password" value={oldPass} onChange={(e) => setOldPass(e.target.value)} autoComplete="current-password" />
            </div>
            <div className="dc-field">
              <label className="dc-field-label" htmlFor="tp-new">New password</label>
              <input id="tp-new" className="dc-input" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} autoComplete="new-password" />
            </div>
            <div>
              <Button variant="primary" loading={saving} disabled={saving || !oldPass || !newPass} onClick={changePassword}>
                {saving ? "Updating…" : "Update password"}
              </Button>
            </div>
            {msg && <Msg tone={msgTone}>{msg}</Msg>}
          </div>
        </Panel>
      </div>

      <div style={{ marginTop: 20 }}>
        <PasskeyCard />
      </div>
    </Screen>
  );
}
