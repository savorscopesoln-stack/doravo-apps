import React, { useState, useEffect, useRef } from "react";
import API, { resolvePhotoUrl } from "../../api";
import PasskeyCard from "../../components/PasskeyCard";
import { setMyPhoto } from "../../utils/profilePhoto";
import useSchoolSettings from "../../hooks/useSchoolSettings";
import { schoolInfoFromSettings } from "../../utils/schoolInfo";
import { UserRound, KeyRound, CheckCircle2, AlertTriangle, Camera, IdCard, Save, Send } from "lucide-react";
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

export default function StudentProfile() {
  const { settings: schoolSettings } = useSchoolSettings();
  const school = schoolInfoFromSettings(schoolSettings);

  const [user, setUser] = useState({});
  const [loading, setLoading] = useState(true);

  // editable profile details (everything except name/admissionNo)
  const [studentClass, setStudentClass] = useState("");
  const [gender, setGender] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [assessmentNumber, setAssessmentNumber] = useState("");
  const [detailsMsg, setDetailsMsg] = useState("");
  const [detailsTone, setDetailsTone] = useState("success");
  const [savingDetails, setSavingDetails] = useState(false);

  // Classes come from the same endpoint the admin e-assessment screens use,
  // so a student can only pick a class that exists.
  const [classes, setClasses] = useState([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [classesError, setClassesError] = useState(false);

  // pending change request (once the profile has been completed once)
  const [pendingRequest, setPendingRequest] = useState(null);

  // password change
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [msgTone, setMsgTone] = useState("success");
  const [saving, setSaving] = useState(false);

  // profile photo
  const [photoMsg, setPhotoMsg] = useState("");
  const [photoTone, setPhotoTone] = useState("success");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const fileInputRef = useRef(null);

  // Issue and expiry years printed on the ID card.
  const issueYear = new Date().getFullYear();
  const expiryYear = issueYear + 1;

  /* ================= LOAD PROFILE ================= */
  const loadProfile = async () => {
    try {
      setLoading(true);
      const res = await API.get("/student/profile");
      setUser(res.data);
      setStudentClass(res.data.studentClass || "");
      setGender(res.data.gender || "");
      setEmail(res.data.email || "");
      setPhone(res.data.phone || "");
      setAssessmentNumber(res.data.assessmentNumber || "");

      if (res.data.profileCompleted) {
        try {
          const reqRes = await API.get("/student/profile-change-requests/mine");
          if (reqRes.data && reqRes.data.status === "pending") setPendingRequest(reqRes.data);
        } catch (err) {
          console.log(err);
        }
      }
    } catch (err) {
      console.log(err);
    } finally {
      setLoading(false);
    }
  };

  /* ================= LOAD CLASSES ================= */
  const loadClasses = async () => {
    try {
      setClassesLoading(true);
      setClassesError(false);
      const res = await API.get("/e-assessments/classes");
      setClasses(res.data || []);
    } catch (err) {
      console.log(err);
      setClassesError(true);
    } finally {
      setClassesLoading(false);
    }
  };

  useEffect(() => {
    loadProfile();
    loadClasses();
  }, []);

  // Keep the student's current class selectable even if it is not in the
  // fetched list (an older free-text value, or a renamed class).
  const classOptions = (() => {
    const names = classes.map((c) => c.name ?? c.class_name).filter(Boolean);
    if (studentClass && !names.includes(studentClass)) return [studentClass, ...names];
    return names;
  })();

  /* ================= SAVE PROFILE DETAILS =================
     The first save goes straight onto the Students row and sets
     profileCompleted. Every later save is queued as a change request
     that needs admin approval. */
  const saveDetails = async () => {
    if (!studentClass.trim() || !gender.trim() || !email.trim() || !phone.trim()) {
      setDetailsTone("error");
      setDetailsMsg("Class, gender, email and phone are required.");
      return;
    }

    const payload = {
      studentClass: studentClass.trim(),
      gender: gender.trim(),
      email: email.trim(),
      phone: phone.trim(),
      assessmentNumber: assessmentNumber.trim(),
    };

    try {
      setDetailsMsg("");
      setSavingDetails(true);

      if (user.profileCompleted) {
        const res = await API.post("/student/profile-change-requests", payload);
        setPendingRequest({ status: "pending", ...payload });
        setDetailsTone("success");
        setDetailsMsg(res.data?.message || "Change request sent for admin approval.");
      } else {
        const res = await API.put("/student/profile", payload);
        if (res.data?.token) localStorage.setItem("token", res.data.token);
        if (res.data?.user) localStorage.setItem("user", JSON.stringify(res.data.user));
        setUser((u) => ({ ...u, ...(res.data?.profile || {}) }));
        setDetailsTone("success");
        setDetailsMsg("Profile details updated.");
      }
    } catch (err) {
      console.log(err);
      setDetailsTone("error");
      setDetailsMsg(err.response?.data?.message || "Your profile details could not be updated.");
    } finally {
      setSavingDetails(false);
    }
  };

  /* ================= PHOTO UPLOAD ================= */
  const handlePhotoSelect = async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    try {
      setPhotoMsg("");
      setUploadingPhoto(true);
      const fd = new FormData();
      fd.append("photo", file);
      const res = await API.put("/student/profile/photo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setUser((u) => ({ ...u, photoUrl: res.data.photoUrl }));
      setMyPhoto(res.data.photoUrl); // update 32: the sidebar / top-bar avatar changes at once
      setPhotoTone("success");
      setPhotoMsg("Profile photo updated.");
    } catch (err) {
      console.log(err);
      setPhotoTone("error");
      setPhotoMsg(err.response?.data?.message || "The photo could not be uploaded.");
    } finally {
      setUploadingPhoto(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  /* ================= CHANGE PASSWORD ================= */
  const changePassword = async () => {
    try {
      setMsg("");
      setSaving(true);
      await API.put("/auth/change-password", { oldPassword, newPassword });
      setMsgTone("success");
      setMsg("Password updated.");
      setOldPassword("");
      setNewPassword("");
    } catch (err) {
      console.log(err);
      setMsgTone("error");
      setMsg(err.response?.data?.message || "Your password could not be updated.");
    } finally {
      setSaving(false);
    }
  };

  const photoSrc = user.photoUrl ? resolvePhotoUrl(user.photoUrl) : null;

  const record = [
    ["Name", user.name],
    ["Admission number", user.admissionNo],
    ["Role", user.role ? user.role.charAt(0).toUpperCase() + user.role.slice(1) : null],
    ["Class", user.studentClass],
    ["Gender", user.gender],
    ["Email", user.email],
    ["Phone", user.phone],
    ["Assessment number", user.assessmentNumber],
  ];

  /* ================= UI ================= */
  return (
    <Screen>
      <style>{PR_CSS}</style>
      <PageHeader
        title="My profile"
        desc="Your student record, ID card and sign-in security."
        Icon={UserRound}
        actions={!loading && (
          <Badge tone={user.profileCompleted ? "success" : "warning"}>
            {user.profileCompleted ? "Profile complete" : "Profile incomplete"}
          </Badge>
        )}
      />

      <div className="dc-grid dc-grid-main">
        <Panel title="Account" Icon={IdCard} style={{ alignSelf: "start" }}>
          {loading ? (
            <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading profile…</p>
          ) : (
            <div className="pr-top">
              {/* Student ID card */}
              <div className="pr-id" aria-label="Student ID card">
                <div className="pr-id-head">
                  <div className="pr-id-school">{school.shortName || school.name}</div>
                  <div className="pr-id-sub">Student identification</div>
                </div>
                <div className="pr-id-body">
                  {photoSrc ? (
                    <img className="pr-id-photo" src={photoSrc} alt="Student" />
                  ) : (
                    <div className="pr-id-photo" aria-hidden="true">{user.name?.charAt(0) || "S"}</div>
                  )}
                  <div className="pr-id-name">{user.name || "Student"}</div>
                  <Badge>{studentClass || "No class"}</Badge>
                  <div className="pr-id-rows">
                    <div className="pr-id-row"><span>Admission no.</span><span>{user.admissionNo || "N/A"}</span></div>
                    <div className="pr-id-row"><span>Gender</span><span>{gender || "N/A"}</span></div>
                    <div className="pr-id-row"><span>Assessment no.</span><span>{assessmentNumber || "N/A"}</span></div>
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
                      {photoSrc ? "Used on your ID card. JPG, PNG or WebP." : "No photo yet. Your student ID needs one."}
                    </div>
                  </div>
                  <Button size="sm" Icon={Camera} loading={uploadingPhoto} disabled={uploadingPhoto} onClick={() => fileInputRef.current?.click()}>
                    {photoSrc ? "Replace" : "Upload"}
                  </Button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handlePhotoSelect}
                    style={{ display: "none" }}
                    aria-label="Profile photo file"
                  />
                </div>
                {photoMsg && <div style={{ margin: "-4px 0 16px" }}><Msg tone={photoTone}>{photoMsg}</Msg></div>}

                <dl className="pr-dl">
                  {record.map(([k, v]) => (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>{v || "—"}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          )}
        </Panel>

        <div style={{ display: "grid", gap: 20, alignContent: "start", minWidth: 0 }}>
          <Panel
            title="Profile details"
            Icon={UserRound}
            desc={user.profileCompleted ? "Your profile is set up. Changes now need admin approval before they apply." : "Complete these details to finish setting up your account."}
          >
            <div className="pr-stack">
              {pendingRequest && (
                <div className="dc-inline" data-tone="warning" style={{ marginTop: 0 }}>
                  <AlertTriangle size={14} />
                  <span>A change request is waiting for approval. Sending again updates that request.</span>
                </div>
              )}

              <div className="dc-field">
                <label className="dc-field-label" htmlFor="pr-class">Class</label>
                <select id="pr-class" className="dc-select" value={studentClass} onChange={(e) => setStudentClass(e.target.value)} disabled={classesLoading}>
                  <option value="">{classesLoading ? "Loading classes…" : "Select class"}</option>
                  {classOptions.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
                {classesError && (
                  <span className="dc-field-hint">The class list could not be loaded. Refresh the page.{studentClass ? " Your current class stays selected." : ""}</span>
                )}
                {!classesLoading && !classesError && classes.length === 0 && (
                  <span className="dc-field-hint">No classes have been set up yet. Contact your administrator.</span>
                )}
              </div>

              <div className="dc-form-2">
                <div className="dc-field">
                  <label className="dc-field-label" htmlFor="pr-gender">Gender</label>
                  <select id="pr-gender" className="dc-select" value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="">Select gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                  </select>
                </div>
                <div className="dc-field">
                  <label className="dc-field-label" htmlFor="pr-phone">Phone number</label>
                  <input id="pr-phone" className="dc-input" type="tel" placeholder="07XXXXXXXX" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
                </div>
              </div>

              <div className="dc-field">
                <label className="dc-field-label" htmlFor="pr-email">Email</label>
                <input id="pr-email" className="dc-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
              </div>

              <div className="dc-field">
                <label className="dc-field-label" htmlFor="pr-assess">Assessment number</label>
                <input id="pr-assess" className="dc-input" type="text" value={assessmentNumber} onChange={(e) => setAssessmentNumber(e.target.value)} />
              </div>

              <div>
                <Button variant="primary" Icon={user.profileCompleted ? Send : Save} loading={savingDetails} disabled={savingDetails} onClick={saveDetails}>
                  {user.profileCompleted ? "Send for approval" : "Save details"}
                </Button>
              </div>
              {detailsMsg && <Msg tone={detailsTone}>{detailsMsg}</Msg>}
            </div>
          </Panel>

          <Panel title="Change password" Icon={KeyRound}>
            <div className="pr-stack">
              <div className="dc-field">
                <label className="dc-field-label" htmlFor="pr-old">Current password</label>
                <input id="pr-old" className="dc-input" type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} autoComplete="current-password" />
              </div>
              <div className="dc-field">
                <label className="dc-field-label" htmlFor="pr-new">New password</label>
                <input id="pr-new" className="dc-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
              </div>
              <div>
                <Button variant="primary" loading={saving} disabled={saving || !oldPassword || !newPassword} onClick={changePassword}>
                  Update password
                </Button>
              </div>
              {msg && <Msg tone={msgTone}>{msg}</Msg>}
            </div>
          </Panel>
        </div>
      </div>

      <div style={{ marginTop: 20 }}>
        <PasskeyCard />
      </div>
    </Screen>
  );
}
