import React, { useEffect, useState, useRef } from "react";
import API, { resolvePhotoUrl } from "../api";
import useSchoolSettings from "../hooks/useSchoolSettings";
import {
  Save, CheckCircle2, Building2, Plus, Trash2,
  Star, Upload, FileCheck2, Stamp, X, SlidersHorizontal,
} from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Screen, PageHeader, Toast, ConfirmProvider, useConfirm, Button } from "../components/dashboard/DashboardKit";

/* ═══════════════════════════════════════════════════════════
   SCHOOL SETTINGS — this school's own identity (name, address,
   phone/email, exam-body centre code, number of classes, logo)
   plus the officials (Principal, Dean, etc.) whose names appear
   on downloaded reports and certificates. Doravo Core itself
   isn't tied to any one school, so every report/slip reads this
   table instead of a hard-coded string — see backend
   routes/schoolSettings.js and utils/ensureSchema.js.

   Grantable like "Website" (see App.jsx / permissions.js) —
   this is the school's own data, not a platform-level setting.
═══════════════════════════════════════════════════════════ */

const C = {
  card: "var(--card)", border: "var(--border)",
  textPri: "var(--text)", textSec: "var(--text-secondary)", textMuted: "var(--text-muted)",
  accent: "var(--primary)", success: "var(--success)", danger: "var(--destructive)", white: "#ffffff",
};

const sx = {
  grid: { display: "grid", gridTemplateColumns: "minmax(0, 1.1fr) minmax(0, 0.9fr)", gap: 20, alignItems: "start" },
  card: { background: C.card, border: `1px solid ${C.border}`, borderRadius: "var(--radius)", padding: 20, boxShadow: "var(--shadow-sm)", marginBottom: 20 },
  cardTitle: { display: "flex", alignItems: "center", gap: 8, fontSize: 15, fontWeight: 600, color: C.textPri, margin: "0 0 16px", letterSpacing: "-0.01em" },
  fieldLabel: { display: "block", marginBottom: 6 },
  row: { display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12, marginBottom: 14 },
  fieldWrap: { marginBottom: 14 },
  officialRow: { display: "grid", gridTemplateColumns: "auto 50px minmax(0,1fr) minmax(0,1fr) 40px 40px auto auto", gap: 8, alignItems: "center", padding: "10px 0", borderBottom: `1px solid ${C.border}` },
  sigThumb: { width: 40, height: 40, borderRadius: 8, border: `1px dashed var(--border-strong)`, background: "var(--hover)", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden", cursor: "pointer", padding: 0, flexShrink: 0 },
  rankInput: { width: 50, textAlign: "center", padding: "0 6px" },
  logoBox: { width: 88, height: 88, borderRadius: "var(--radius-sm)", border: `1px dashed var(--border-strong)`, display: "flex", alignItems: "center", justifyContent: "center", background: "var(--hover)", overflow: "hidden", flexShrink: 0 },
};

const SS_CSS = `
  @media (max-width: 1080px) { .ss-grid { grid-template-columns: minmax(0, 1fr) !important; } }
  @media (max-width: 760px) { .ss-row { grid-template-columns: minmax(0, 1fr) !important; } }
  .ss-danger:hover:not(:disabled) { color: var(--destructive); background: var(--destructive-tint); }
  .ss-chip { display: inline-flex; align-items: center; gap: 6px; padding: 6px 12px; border-radius: 999px; border: 1px solid var(--border); background: var(--card); color: var(--text); font: inherit; font-size: 12.5px; cursor: pointer; }
  .ss-chip:hover { border-color: var(--border-strong); }
  .ss-chip[aria-pressed='true'] { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); }
`;

const emptyForm = {
  schoolName: "", shortName: "", motto: "", centreCode: "",
  address: "", phone: "", email: "", website: "", numberOfClasses: "", finalYear: "3", lastPromotedAt: null, logoUrl: "", governmentLogoUrl: "", stampUrl: "",
  reportTheme: "", reportSubjects: [],
};

export default function SchoolSettings() {
  return (
    <ConfirmProvider>
      <SchoolSettingsInner />
    </ConfirmProvider>
  );
}

function SchoolSettingsInner() {
  const askConfirm = useConfirm();
  const navigate = useNavigate();
  const { settings, officials, classTeachers, loading, refresh } = useSchoolSettings();

  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [toast, setToast] = useState(null);
  const [uploadingStamp, setUploadingStamp] = useState(false);
  const [uploadingGovLogo, setUploadingGovLogo] = useState(false);
  const fileInputRef = useRef(null);
  const stampInputRef = useRef(null);
  const govLogoInputRef = useRef(null);

  // Fixed catalog of downloaded-PDF-report color palettes — see backend
  // utils/reportThemes.js. Fetched once; falls back to just the default
  // "Slate" swatch if the request fails so the picker still renders.
  const [reportThemes, setReportThemes] = useState([{ key: "slate", name: "Slate (default)", primary: "#2c3e50" }]);

  useEffect(() => {
    API.get("/school-settings/report-themes")
      .then((res) => { if (res.data?.themes?.length) setReportThemes(res.data.themes); })
      .catch(() => {});
  }, []);

  const [newOfficial, setNewOfficial] = useState({ title: "", name: "", teacherId: "", signatureUrl: "", stampUrl: "" });
  const [editingId, setEditingId] = useState(null);
  const [editDraft, setEditDraft] = useState({});

  // Personalised signature-image upload — shared by both the Officials
  // and Class Teachers lists below, since it's the same two-step
  // upload-then-save pattern as the logo/stamp uploads (POST returns a
  // URL, which then rides along with the create/update call). One
  // hidden file input + a "who am I uploading for right now" ref does
  // for every row instead of one input per row.
  const signatureInputRef = useRef(null);
  const pendingSignatureTargetRef = useRef(null); // { kind: "official" | "classTeacher", target: "new" | <id> }
  const [uploadingSignatureFor, setUploadingSignatureFor] = useState(null); // `${kind}:${target}` while in flight

  const triggerSignatureUpload = (kind, target) => {
    pendingSignatureTargetRef.current = { kind, target };
    signatureInputRef.current?.click();
  };

  const handleSignatureFileChange = async (e) => {
    const file = e.target.files?.[0];
    const pending = pendingSignatureTargetRef.current;
    if (!file || !pending) return;
    const { kind, target } = pending;
    setUploadingSignatureFor(`${kind}:${target}`);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const endpoint = kind === "official"
        ? "/school-settings/officials/signature"
        : "/school-settings/class-teachers/signature";
      const res = await API.post(endpoint, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const url = res.data.url;
      if (kind === "official") {
        if (target === "new") setNewOfficial((n) => ({ ...n, signatureUrl: url }));
        else setEditDraft((d) => ({ ...d, signatureUrl: url }));
      } else {
        if (target === "new") setNewClassTeacher((n) => ({ ...n, signatureUrl: url }));
        else setEditCtDraft((d) => ({ ...d, signatureUrl: url }));
      }
      showToast("success", "Signature uploaded. Remember to save.");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Signature upload failed");
    } finally {
      setUploadingSignatureFor(null);
      pendingSignatureTargetRef.current = null;
      if (signatureInputRef.current) signatureInputRef.current.value = "";
    }
  };

  // Small clickable thumbnail used for every signature slot below —
  // shows the uploaded image (or a placeholder icon) and opens the
  // file picker for that specific row on click.
  const RemoveBadge = ({ onRemove, label }) => (
    <button type="button" onClick={onRemove} title={label} aria-label={label}
      style={{ position: "absolute", top: -7, right: -7, width: 18, height: 18, borderRadius: "50%", border: "1px solid var(--border)", background: "var(--card)", color: "var(--destructive)", boxShadow: "var(--shadow-sm)", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}>
      <X size={11} strokeWidth={2.5} />
    </button>
  );

  const SignatureThumb = ({ url, uploading, onClick, title, onRemove }) => (
    <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      <button type="button" onClick={onClick} disabled={uploading} title={title || (url ? "Replace signature" : "Upload signature")} style={sx.sigThumb}>
        {url ? (
          <img src={resolvePhotoUrl(url)} alt="Signature" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : (
          <FileCheck2 size={14} color={C.textMuted} />
        )}
      </button>
      {url && onRemove && <RemoveBadge onRemove={onRemove} label="Delete signature" />}
    </span>
  );

  // Personalised STAMP-image upload — same shared two-step pattern as
  // the signature upload above (its own hidden input + "who am I
  // uploading for" ref), but posting to the .../stamp endpoints and
  // writing stampUrl instead of signatureUrl. Kept as a separate ref/
  // state pair from the signature one above (and from the single
  // school-wide stampInputRef further up) so a signature pick and a
  // stamp pick for the same row never race each other.
  const personalStampInputRef = useRef(null);
  const pendingPersonalStampTargetRef = useRef(null); // { kind: "official" | "classTeacher", target: "new" | <id> }
  const [uploadingPersonalStampFor, setUploadingPersonalStampFor] = useState(null); // `${kind}:${target}` while in flight

  const triggerPersonalStampUpload = (kind, target) => {
    pendingPersonalStampTargetRef.current = { kind, target };
    personalStampInputRef.current?.click();
  };

  const handlePersonalStampFileChange = async (e) => {
    const file = e.target.files?.[0];
    const pending = pendingPersonalStampTargetRef.current;
    if (!file || !pending) return;
    const { kind, target } = pending;
    setUploadingPersonalStampFor(`${kind}:${target}`);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const endpoint = kind === "official"
        ? "/school-settings/officials/stamp"
        : "/school-settings/class-teachers/stamp";
      const res = await API.post(endpoint, fd, { headers: { "Content-Type": "multipart/form-data" } });
      const url = res.data.url;
      if (kind === "official") {
        if (target === "new") setNewOfficial((n) => ({ ...n, stampUrl: url }));
        else setEditDraft((d) => ({ ...d, stampUrl: url }));
      } else {
        if (target === "new") setNewClassTeacher((n) => ({ ...n, stampUrl: url }));
        else setEditCtDraft((d) => ({ ...d, stampUrl: url }));
      }
      showToast("success", "Stamp uploaded. Remember to save.");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Stamp upload failed");
    } finally {
      setUploadingPersonalStampFor(null);
      pendingPersonalStampTargetRef.current = null;
      if (personalStampInputRef.current) personalStampInputRef.current.value = "";
    }
  };

  // Same clickable-thumbnail pattern as SignatureThumb above, for this
  // individual's own stamp instead of their signature.
  const StampThumb = ({ url, uploading, onClick, title, onRemove }) => (
    <span style={{ position: "relative", display: "inline-flex", flexShrink: 0 }}>
      <button type="button" onClick={onClick} disabled={uploading} title={title || (url ? "Replace stamp" : "Upload stamp")} style={sx.sigThumb}>
        {url ? (
          <img src={resolvePhotoUrl(url)} alt="Stamp" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : (
          <Stamp size={14} color={C.textMuted} />
        )}
      </button>
      {url && onRemove && <RemoveBadge onRemove={onRemove} label="Delete stamp" />}
    </span>
  );

  // Teachers to pick from instead of hand-typing a name — see
  // GET /school-settings/officials/teachers.
  const [teachers, setTeachers] = useState([]);
  useEffect(() => {
    API.get("/school-settings/officials/teachers")
      .then((res) => setTeachers(res.data?.teachers || []))
      .catch(() => {});
  }, []);

  // Every class in use (Students.studentClass) — see GET /api/meta/classes
  // — so a Class Teacher / Lecturer can be assigned per class instead of
  // typing the class name freehand and risking a mismatch with the
  // report card's lookup.
  const [classes, setClasses] = useState([]);
  useEffect(() => {
    API.get("/meta/classes")
      .then((res) => setClasses((res.data || []).map((r) => r.class_name).filter(Boolean)))
      .catch(() => {});
  }, []);

  const [newClassTeacher, setNewClassTeacher] = useState({ className: "", title: "Class Teacher / Lecturer", name: "", teacherId: "", signatureUrl: "", stampUrl: "" });
  const [editingCtId, setEditingCtId] = useState(null);
  const [editCtDraft, setEditCtDraft] = useState({});

  // All subjects in the system, so the admin can pick which ones are
  // allowed to appear on report cards (StudentReport.jsx). An empty
  // selection means "show every subject" — the same behaviour as
  // before this feature existed, so nothing breaks for schools that
  // never touch this setting.
  const [allSubjects, setAllSubjects] = useState([]);
  useEffect(() => {
    API.get("/subjects")
      .then((res) => setAllSubjects(res.data || []))
      .catch(() => {});
  }, []);

  const toggleReportSubject = (id) => {
    setForm((f) => {
      const has = f.reportSubjects.includes(id);
      return {
        ...f,
        reportSubjects: has
          ? f.reportSubjects.filter((x) => x !== id)
          : [...f.reportSubjects, id],
      };
    });
  };


  useEffect(() => {
    if (settings) {
      setForm({
        schoolName: settings.schoolName || "",
        shortName: settings.shortName || "",
        motto: settings.motto || "",
        centreCode: settings.centreCode || "",
        address: settings.address || "",
        phone: settings.phone || "",
        email: settings.email || "",
        website: settings.website || "",
        numberOfClasses: settings.numberOfClasses ?? "",
        finalYear: String(settings.finalYear || 3),
        lastPromotedAt: settings.lastPromotedAt || null,
        logoUrl: settings.logoUrl || "",
        governmentLogoUrl: settings.governmentLogoUrl || "",
        stampUrl: settings.stampUrl || "",
        reportTheme: settings.reportTheme || "",
        reportSubjects: Array.isArray(settings.reportSubjects) ? settings.reportSubjects : [],
      });
    }
  }, [settings]);

  const showToast = (type, msg) => {
    setToast({ type, msg, id: Date.now() });
    setTimeout(() => setToast(null), 4000);
  };

  const handleField = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const handleLogoPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await API.post("/school-settings/logo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setForm((f) => ({ ...f, logoUrl: res.data.url }));
      showToast("success", "Logo uploaded. Remember to save.");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Logo upload failed");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleGovLogoPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGovLogo(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await API.post("/school-settings/government-logo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setForm((f) => ({ ...f, governmentLogoUrl: res.data.url }));
      showToast("success", "Government logo uploaded. Remember to save.");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Government logo upload failed");
    } finally {
      setUploadingGovLogo(false);
      if (govLogoInputRef.current) govLogoInputRef.current.value = "";
    }
  };

  const handleStampPick = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingStamp(true);
    try {
      const fd = new FormData();
      fd.append("image", file);
      const res = await API.post("/school-settings/stamp", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setForm((f) => ({ ...f, stampUrl: res.data.url }));
      showToast("success", "Stamp uploaded. Remember to save.");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Stamp upload failed");
    } finally {
      setUploadingStamp(false);
      if (stampInputRef.current) stampInputRef.current.value = "";
    }
  };

  const handleSave = async () => {
    if (!form.schoolName.trim()) {
      showToast("error", "School name is required");
      return;
    }
    setSaving(true);
    try {
      await API.put("/school-settings", form);
      await refresh();
      showToast("success", "School details saved");
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to save");
    } finally {
      setSaving(false);
    }
  };

  const addOfficial = async () => {
    if (!newOfficial.title.trim()) return;
    if (!newOfficial.teacherId && !newOfficial.name.trim()) {
      showToast("error", "Pick a teacher or type a name");
      return;
    }
    try {
      await API.post("/school-settings/officials", {
        title: newOfficial.title.trim(),
        name: newOfficial.name.trim(),
        teacherId: newOfficial.teacherId || null,
        sortOrder: officials.length + 1,
        isSignatory: false,
        signatureUrl: newOfficial.signatureUrl || null,
        stampUrl: newOfficial.stampUrl || null,
      });
      setNewOfficial({ title: "", name: "", teacherId: "", signatureUrl: "", stampUrl: "" });
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to add official");
    }
  };

  const startEdit = (o) => {
    setEditingId(o.id);
    setEditDraft({
      title: o.title,
      name: o.teacherId ? "" : (o.name || ""),
      teacherId: o.teacherId || "",
      sortOrder: o.sortOrder,
      isSignatory: !!o.isSignatory,
      signatureUrl: o.signatureUrl || "",
      stampUrl: o.stampUrl || "",
    });
  };

  const saveEdit = async (id) => {
    try {
      await API.put(`/school-settings/officials/${id}`, editDraft);
      setEditingId(null);
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to update official");
    }
  };

  // Delete a saved signature/stamp straight away (saved rows): re-PUT the row with that image cleared.
  const removeSavedImage = async (kind, row, field) => {
    const what = field === "signatureUrl" ? "signature" : "stamp";
    if (!(await askConfirm(`Delete this ${what}?`, { confirmLabel: "Delete", danger: true }))) return;
    try {
      const base = { title: row.title, name: row.teacherId ? "" : (row.name || ""), teacherId: row.teacherId || "", sortOrder: row.sortOrder,
        signatureUrl: row.signatureUrl || "", stampUrl: row.stampUrl || "" };
      if (kind === "official") await API.put(`/school-settings/officials/${row.id}`, { ...base, isSignatory: !!row.isSignatory, [field]: "" });
      else await API.put(`/school-settings/class-teachers/${row.id}`, { ...base, className: row.className, [field]: "" });
      showToast("success", `${what[0].toUpperCase()}${what.slice(1)} deleted`);
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || `Failed to delete ${what}`);
    }
  };

  const deleteOfficial = async (id) => {
    if (!(await askConfirm("Remove this official? They will no longer appear on downloaded reports.", { confirmLabel: "Remove", danger: true }))) return;
    try {
      await API.delete(`/school-settings/officials/${id}`);
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to remove official");
    }
  };

  /* ── Class Teachers / Lecturers (per-class rank) ──
     Same add/edit/delete shape as Officials above, but every entry is
     scoped to one class — see routes/schoolSettings.js's /class-teachers
     endpoints. Printed automatically on a student's own report card
     for their class instead of a blank hand-signed line. */
  const addClassTeacher = async () => {
    if (!newClassTeacher.className) {
      showToast("error", "Pick a class");
      return;
    }
    if (!newClassTeacher.teacherId && !newClassTeacher.name.trim()) {
      showToast("error", "Pick a teacher or type a name");
      return;
    }
    try {
      const sameClassCount = classTeachers.filter((c) => c.className === newClassTeacher.className).length;
      await API.post("/school-settings/class-teachers", {
        className: newClassTeacher.className,
        title: newClassTeacher.title.trim() || "Class Teacher / Lecturer",
        name: newClassTeacher.name.trim(),
        teacherId: newClassTeacher.teacherId || null,
        sortOrder: sameClassCount + 1,
        signatureUrl: newClassTeacher.signatureUrl || null,
        stampUrl: newClassTeacher.stampUrl || null,
      });
      setNewClassTeacher({ className: "", title: "Class Teacher / Lecturer", name: "", teacherId: "", signatureUrl: "", stampUrl: "" });
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to add class teacher");
    }
  };

  const startEditCt = (c) => {
    setEditingCtId(c.id);
    setEditCtDraft({
      className: c.className,
      title: c.title,
      name: c.teacherId ? "" : (c.name || ""),
      teacherId: c.teacherId || "",
      sortOrder: c.sortOrder,
      signatureUrl: c.signatureUrl || "",
      stampUrl: c.stampUrl || "",
    });
  };

  const saveEditCt = async (id) => {
    try {
      await API.put(`/school-settings/class-teachers/${id}`, editCtDraft);
      setEditingCtId(null);
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to update class teacher");
    }
  };

  const deleteClassTeacher = async (id) => {
    if (!(await askConfirm("Remove this class teacher?", { confirmLabel: "Remove", danger: true }))) return;
    try {
      await API.delete(`/school-settings/class-teachers/${id}`);
      await refresh();
    } catch (err) {
      showToast("error", err?.response?.data?.message || "Failed to remove class teacher");
    }
  };

  return (
    <Screen>
      <style>{SS_CSS}</style>
      <Toast toast={toast} />
      {/* Shared hidden pickers for the per-person signature / stamp thumbnails (officials and class
          teachers). They were lost in a redesign, so those upload buttons opened nothing. */}
      <input
        ref={signatureInputRef} type="file" accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }} onChange={handleSignatureFileChange}
      />
      <input
        ref={personalStampInputRef} type="file" accept="image/png,image/jpeg,image/webp"
        style={{ display: "none" }} onChange={handlePersonalStampFileChange}
      />
      <PageHeader
        title="School settings"
        Icon={Building2}
        desc="Your school's identity. Every report, result slip and certificate downloaded from Doravo Core uses these details."
        actions={<Button Icon={SlidersHorizontal} onClick={() => navigate("/curriculum-setup")}>Curriculum setup</Button>}
      />

      <div style={sx.grid} className="ss-grid">
        {/* ── LEFT: school details form ── */}
        <div style={sx.card}>
          <h3 style={sx.cardTitle}>School details</h3>

          <div style={{ display: "flex", gap: 16, marginBottom: 18 }}>
            <div style={sx.logoBox}>
              {form.logoUrl ? (
                <img src={resolvePhotoUrl(form.logoUrl)} alt="Logo" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              ) : (
                <Building2 size={28} color={C.textMuted} />
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start", gap: 8 }}>
              <input ref={fileInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={handleLogoPick} />
              <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
                <Upload size={14} /> {uploading ? "Uploading…" : form.logoUrl ? "Replace logo" : "Upload logo"}
              </button>
              {form.logoUrl && (
                <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => { setForm((f) => ({ ...f, logoUrl: "" })); showToast("success", "Logo removed. Remember to save."); }}>
                  <Trash2 size={14} /> Delete logo
                </button>
              )}
              <span style={{ fontSize: 11.5, color: C.textMuted }}>Shown on the login screen and at the top of downloaded reports.</span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 16, marginBottom: 18 }}>
            <div style={sx.logoBox}>
              {form.governmentLogoUrl ? (
                <img src={resolvePhotoUrl(form.governmentLogoUrl)} alt="Government logo" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              ) : (
                <Building2 size={28} color={C.textMuted} />
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start", gap: 8 }}>
              <input ref={govLogoInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={handleGovLogoPick} />
              <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => govLogoInputRef.current?.click()} disabled={uploadingGovLogo}>
                <Upload size={14} /> {uploadingGovLogo ? "Uploading…" : form.governmentLogoUrl ? "Replace government logo" : "Upload government logo"}
              </button>
              {form.governmentLogoUrl && (
                <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => setForm((f) => ({ ...f, governmentLogoUrl: "" }))}>
                  <Trash2 size={14} /> Delete government logo
                </button>
              )}
              <span style={{ fontSize: 11.5, color: C.textMuted }}>Printed at the top right of downloaded documents, opposite the school logo (top left).</span>
            </div>
          </div>

          <div style={{ display: "flex", gap: 16, marginBottom: 18 }}>
            <div style={sx.logoBox}>
              {form.stampUrl ? (
                <img src={resolvePhotoUrl(form.stampUrl)} alt="Official stamp" style={{ width: "100%", height: "100%", objectFit: "contain" }} />
              ) : (
                <FileCheck2 size={28} color={C.textMuted} />
              )}
            </div>
            <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "flex-start", gap: 8 }}>
              <input ref={stampInputRef} type="file" accept="image/png,image/jpeg,image/webp" style={{ display: "none" }} onChange={handleStampPick} />
              <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => stampInputRef.current?.click()} disabled={uploadingStamp}>
                <Upload size={14} /> {uploadingStamp ? "Uploading…" : form.stampUrl ? "Replace stamp" : "Upload official stamp"}
              </button>
              {form.stampUrl && (
                <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => { setForm((f) => ({ ...f, stampUrl: "" })); showToast("success", "Stamp removed. Remember to save."); }}>
                  <Trash2 size={14} /> Delete stamp
                </button>
              )}
              <span style={{ fontSize: 11.5, color: C.textMuted }}>Embedded next to the signing officials on a downloaded transcript.</span>
            </div>
          </div>

          <div style={sx.fieldWrap}>
            <label className="dc-field-label" style={sx.fieldLabel}>School name *</label>
            <input className="dc-input" value={form.schoolName} onChange={handleField("schoolName")} placeholder="e.g. Asumbi Teachers Training College" />
          </div>

          <div style={sx.row} className="ss-row">
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Short name</label>
              <input className="dc-input" value={form.shortName} onChange={handleField("shortName")} placeholder="e.g. ASUMBI TTC" />
            </div>
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Centre code</label>
              <input className="dc-input" value={form.centreCode} onChange={handleField("centreCode")} placeholder="e.g. ASB-214" />
            </div>
          </div>

          <div style={sx.fieldWrap}>
            <label className="dc-field-label" style={sx.fieldLabel}>Motto / tagline</label>
            <input className="dc-input" value={form.motto} onChange={handleField("motto")} />
          </div>

          <div style={sx.fieldWrap}>
            <label className="dc-field-label" style={sx.fieldLabel}>Address</label>
            <input className="dc-input" value={form.address} onChange={handleField("address")} placeholder="P.O. Box …" />
          </div>

          <div style={sx.row} className="ss-row">
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Phone</label>
              <input className="dc-input" value={form.phone} onChange={handleField("phone")} />
            </div>
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Email</label>
              <input className="dc-input" value={form.email} onChange={handleField("email")} />
            </div>
          </div>

          <div style={sx.row} className="ss-row">
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Website</label>
              <input className="dc-input" value={form.website} onChange={handleField("website")} placeholder="https://…" />
            </div>
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Number of classes</label>
              <input className="dc-input" type="number" min="0" value={form.numberOfClasses} onChange={handleField("numberOfClasses")} />
            </div>
          </div>

          <div style={sx.row} className="ss-row">
            <div>
              <label className="dc-field-label" style={sx.fieldLabel} htmlFor="ss-final-year">Final year of study</label>
              <select id="ss-final-year" className="dc-input" value={form.finalYear} onChange={handleField("finalYear")}>
                {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => <option key={n} value={String(n)}>Year {n}</option>)}
              </select>
              <p style={{ margin: "6px 0 0", fontSize: 11.5, color: C.textMuted }}>
                Promote Year graduates students in this year and moves everyone else up one year.
              </p>
            </div>
            <div>
              <label className="dc-field-label" style={sx.fieldLabel}>Last promotion</label>
              <input className="dc-input" readOnly value={form.lastPromotedAt ? new Date(form.lastPromotedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }) : "Not yet recorded"} />
              <p style={{ margin: "6px 0 0", fontSize: 11.5, color: C.textMuted }}>
                Promote Year can run once every 6 months.
              </p>
            </div>
          </div>

          <div style={sx.fieldWrap}>
            <label className="dc-field-label" style={sx.fieldLabel}>Report theme</label>
            <p style={{ margin: "-2px 0 10px", fontSize: 11.5, color: C.textMuted }}>
              Colors every downloaded PDF report (Main Examination Summary, Subject Results,
              Grade Distribution, Timetable, and every other report export) is drawn in.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {reportThemes.map((t) => {
                const selected = (form.reportTheme || "slate") === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, reportTheme: t.key }))}
                    title={t.name}
                    style={{
                      display: "flex", alignItems: "center", gap: 8,
                      padding: "8px 12px", borderRadius: 10,
                      border: `1px solid ${selected ? t.primary : C.border}`,
                      boxShadow: selected ? `0 0 0 3px ${t.primary}22` : "none",
                      background: selected ? `${t.primary}14` : C.card,
                      cursor: "pointer", fontSize: 12.5, fontWeight: 500, color: C.textPri, fontFamily: "inherit",
                    }}
                  >
                    <span style={{ width: 16, height: 16, borderRadius: "50%", background: t.primary, border: "1px solid rgba(0,0,0,0.1)", flexShrink: 0 }} />
                    {t.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div style={sx.fieldWrap}>
            <label className="dc-field-label" style={sx.fieldLabel}>Subjects shown on report cards</label>
            <p style={{ margin: "-2px 0 10px", fontSize: 11.5, color: C.textMuted }}>
              Choose which subjects appear on the student report card. Leave
              none selected to show every subject (the default).
            </p>
            {allSubjects.length === 0 ? (
              <p style={{ margin: 0, fontSize: 12.5, color: C.textMuted }}>No subjects found.</p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, maxHeight: 220, overflowY: "auto", padding: 2 }}>
                {allSubjects.map((s) => {
                  const selected = form.reportSubjects.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleReportSubject(s.id)}
                      className="ss-chip"
                      aria-pressed={selected}
                    >
                      {selected && <CheckCircle2 size={13} style={{ color: C.accent }} />}
                      {s.name}
                    </button>
                  );
                })}
              </div>
            )}
            {form.reportSubjects.length > 0 && (
              <button
                type="button"
                onClick={() => setForm((f) => ({ ...f, reportSubjects: [] }))}
                className="dc-btn dc-btn-ghost dc-btn-sm" style={{ marginTop: 10 }}
              >
                Clear selection (show all subjects)
              </button>
            )}
          </div>

          <button className="dc-btn dc-btn-primary" style={{ marginTop: 8 }} onClick={handleSave} disabled={saving || loading}>
            <Save size={15} /> {saving ? "Saving…" : "Save school details"}
          </button>
        </div>

        {/* ── RIGHT: officials list ── */}
        <div style={sx.card}>
          <h3 style={sx.cardTitle}>Officials</h3>
          <p style={{ margin: "-10px 0 16px", fontSize: 12.5, color: C.textMuted }}>
            Everyone whose name appears on a result slip or certificate. Pick a teacher or type a name, set the order, and star each person who signs. Starred officials appear on the report's signature line in the order shown.
          </p>

          {officials.map((o) => (
            <div key={o.id} style={sx.officialRow}>
              {editingId === o.id ? (
                <>
                  <button
                    type="button"
                    title="Show on report signature line"
                    style={{ background: "none", border: "none", cursor: "pointer", padding: 0 }}
                    onClick={() => setEditDraft((d) => ({ ...d, isSignatory: !d.isSignatory }))}
                  >
                    <Star size={16} color={editDraft.isSignatory ? C.accent : C.textMuted} fill={editDraft.isSignatory ? C.accent : "none"} />
                  </button>
                  <input
                    className="dc-input dc-num" style={sx.rankInput} type="number" title="Sign/display order"
                    value={editDraft.sortOrder ?? 0}
                    onChange={(e) => setEditDraft((d) => ({ ...d, sortOrder: e.target.value }))}
                  />
                  <input className="dc-input" placeholder="Rank / title (e.g. Deputy Principal)" value={editDraft.title} onChange={(e) => setEditDraft((d) => ({ ...d, title: e.target.value }))} />
                  {editDraft.teacherId ? (
                    <select
                      className="dc-select" value={editDraft.teacherId}
                      onChange={(e) => setEditDraft((d) => ({ ...d, teacherId: e.target.value, name: "" }))}
                    >
                      {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      <option value="">— Type a name instead —</option>
                    </select>
                  ) : (
                    <div style={{ display: "flex", gap: 6 }}>
                      <input className="dc-input" value={editDraft.name} onChange={(e) => setEditDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Full name" />
                      {teachers.length > 0 && (
                        <select className="dc-select" style={{ maxWidth: 40 }} value="" title="Pick a teacher instead" onChange={(e) => e.target.value && setEditDraft((d) => ({ ...d, teacherId: e.target.value, name: "" }))}>
                          <option value="">↴</option>
                          {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                      )}
                    </div>
                  )}
                  <SignatureThumb
                    url={editDraft.signatureUrl}
                    onRemove={() => setEditDraft((d) => ({ ...d, signatureUrl: "" }))}
                    uploading={uploadingSignatureFor === `official:${o.id}`}
                    onClick={() => triggerSignatureUpload("official", o.id)}
                  />
                  <StampThumb
                    url={editDraft.stampUrl}
                    onRemove={() => setEditDraft((d) => ({ ...d, stampUrl: "" }))}
                    uploading={uploadingPersonalStampFor === `official:${o.id}`}
                    onClick={() => triggerPersonalStampUpload("official", o.id)}
                  />
                  <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => saveEdit(o.id)}>Save</button>
                  <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => setEditingId(null)}>Cancel</button>
                </>
              ) : (
                <>
                  <Star size={16} color={o.isSignatory ? C.accent : C.textMuted} fill={o.isSignatory ? C.accent : "none"} />
                  <div style={{ fontSize: 12.5, color: C.textMuted, textAlign: "center" }}>#{o.sortOrder}</div>
                  <div>
                    <div style={{ fontSize: 13.5, fontWeight: 500, color: C.textPri }}>{o.title}</div>
                  </div>
                  <div style={{ fontSize: 13.5, color: C.textSec }}>
                    {o.name || <em style={{ color: C.textMuted }}>No name set</em>}
                    {o.teacherId && <span style={{ marginLeft: 6, fontSize: 11, color: C.textMuted }}>(linked teacher)</span>}
                  </div>
                  <SignatureThumb
                    url={o.signatureUrl}
                    onRemove={() => removeSavedImage("official", o, "signatureUrl")}
                    uploading={uploadingSignatureFor === `official:${o.id}`}
                    onClick={() => triggerSignatureUpload("official", o.id)}
                  />
                  <StampThumb
                    url={o.stampUrl}
                    onRemove={() => removeSavedImage("official", o, "stampUrl")}
                    uploading={uploadingPersonalStampFor === `official:${o.id}`}
                    onClick={() => triggerPersonalStampUpload("official", o.id)}
                  />
                  <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => startEdit(o)}>Edit</button>
                  <button className="dc-btn dc-btn-ghost dc-btn-sm ss-danger" onClick={() => deleteOfficial(o.id)}><Trash2 size={14} /></button>
                </>
              )}
            </div>
          ))}

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr auto auto auto", gap: 8, marginTop: 16, alignItems: "center" }}>
            <input className="dc-input" placeholder="Rank / title (e.g. Dean of Students)" value={newOfficial.title} onChange={(e) => setNewOfficial((n) => ({ ...n, title: e.target.value }))} />
            {newOfficial.teacherId ? (
              <select className="dc-select" value={newOfficial.teacherId} onChange={(e) => setNewOfficial((n) => ({ ...n, teacherId: e.target.value, name: "" }))}>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                <option value="">— Type a name instead —</option>
              </select>
            ) : (
              <select
                className="dc-select" value=""
                onChange={(e) => e.target.value === "__custom__" ? setNewOfficial((n) => ({ ...n, teacherId: "" })) : setNewOfficial((n) => ({ ...n, teacherId: e.target.value, name: "" }))}
              >
                <option value="">Select a teacher…</option>
                {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}{t.subject ? ` — ${t.subject}` : ""}</option>)}
              </select>
            )}
            <SignatureThumb
              url={newOfficial.signatureUrl}
              onRemove={() => setNewOfficial((n) => ({ ...n, signatureUrl: "" }))}
              uploading={uploadingSignatureFor === "official:new"}
              onClick={() => triggerSignatureUpload("official", "new")}
              title="Upload signature (optional)"
            />
            <StampThumb
              url={newOfficial.stampUrl}
              onRemove={() => setNewOfficial((n) => ({ ...n, stampUrl: "" }))}
              uploading={uploadingPersonalStampFor === "official:new"}
              onClick={() => triggerPersonalStampUpload("official", "new")}
              title="Upload stamp (optional)"
            />
            <button className="dc-btn dc-btn-primary" onClick={addOfficial}><Plus size={15} /></button>
          </div>
          {!newOfficial.teacherId && (
            <input
              className="dc-input" style={{ marginTop: 8 }} placeholder="…or type a full name instead"
              value={newOfficial.name} onChange={(e) => setNewOfficial((n) => ({ ...n, name: e.target.value }))}
            />
          )}
        </div>
      </div>

      {/* ── Class Teachers / Lecturers — one rank per class, full width ── */}
      <div style={{ ...sx.card, marginTop: 0 }}>
        <h3 style={sx.cardTitle}>Class teachers and lecturers</h3>
        <p style={{ margin: "-10px 0 16px", fontSize: 12.5, color: C.textMuted }}>
          The teacher or lecturer in charge of each class. The title defaults to "Class Teacher / Lecturer" and can be renamed (for example "Form Tutor"). The top-ranked entry for a class is printed on that class's report cards instead of a blank signature line.
        </p>

        {classTeachers.length === 0 && (
          <p style={{ fontSize: 12.5, color: C.textMuted, marginBottom: 14 }}>No class teachers assigned yet.</p>
        )}

        {classTeachers.map((c) => (
          <div key={c.id} style={sx.officialRow}>
            {editingCtId === c.id ? (
              <>
                <div style={{ fontSize: 12.5, color: C.textMuted, textAlign: "center" }}>#{c.sortOrder}</div>
                <select className="dc-select" value={editCtDraft.className} onChange={(e) => setEditCtDraft((d) => ({ ...d, className: e.target.value }))}>
                  {classes.map((cn) => <option key={cn} value={cn}>{cn}</option>)}
                  {!classes.includes(editCtDraft.className) && editCtDraft.className && (
                    <option value={editCtDraft.className}>{editCtDraft.className}</option>
                  )}
                </select>
                <input className="dc-input" placeholder="Rank / title (e.g. Class Teacher / Lecturer)" value={editCtDraft.title} onChange={(e) => setEditCtDraft((d) => ({ ...d, title: e.target.value }))} />
                {editCtDraft.teacherId ? (
                  <select
                    className="dc-select" value={editCtDraft.teacherId}
                    onChange={(e) => setEditCtDraft((d) => ({ ...d, teacherId: e.target.value, name: "" }))}
                  >
                    {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                    <option value="">— Type a name instead —</option>
                  </select>
                ) : (
                  <div style={{ display: "flex", gap: 6 }}>
                    <input className="dc-input" value={editCtDraft.name} onChange={(e) => setEditCtDraft((d) => ({ ...d, name: e.target.value }))} placeholder="Full name" />
                    {teachers.length > 0 && (
                      <select className="dc-select" style={{ maxWidth: 40 }} value="" title="Pick a teacher instead" onChange={(e) => e.target.value && setEditCtDraft((d) => ({ ...d, teacherId: e.target.value, name: "" }))}>
                        <option value="">↴</option>
                        {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                      </select>
                    )}
                  </div>
                )}
                <SignatureThumb
                  url={editCtDraft.signatureUrl}
                  onRemove={() => setEditCtDraft((d) => ({ ...d, signatureUrl: "" }))}
                  uploading={uploadingSignatureFor === `classTeacher:${c.id}`}
                  onClick={() => triggerSignatureUpload("classTeacher", c.id)}
                />
                <StampThumb
                  url={editCtDraft.stampUrl}
                  onRemove={() => setEditCtDraft((d) => ({ ...d, stampUrl: "" }))}
                  uploading={uploadingPersonalStampFor === `classTeacher:${c.id}`}
                  onClick={() => triggerPersonalStampUpload("classTeacher", c.id)}
                />
                <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => saveEditCt(c.id)}>Save</button>
                <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => setEditingCtId(null)}>Cancel</button>
              </>
            ) : (
              <>
                <div style={{ fontSize: 12.5, color: C.textMuted, textAlign: "center" }}>#{c.sortOrder}</div>
                <div style={{ fontSize: 13.5, fontWeight: 500, color: C.textPri }}>{c.className}</div>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 500, color: C.textPri }}>{c.title}</div>
                </div>
                <div style={{ fontSize: 13.5, color: C.textSec }}>
                  {c.name || <em style={{ color: C.textMuted }}>No name set</em>}
                  {c.teacherId && <span style={{ marginLeft: 6, fontSize: 11, color: C.textMuted }}>(linked teacher)</span>}
                </div>
                <SignatureThumb
                  url={c.signatureUrl}
                  onRemove={() => removeSavedImage("classTeacher", c, "signatureUrl")}
                  uploading={uploadingSignatureFor === `classTeacher:${c.id}`}
                  onClick={() => triggerSignatureUpload("classTeacher", c.id)}
                />
                <StampThumb
                  url={c.stampUrl}
                  onRemove={() => removeSavedImage("classTeacher", c, "stampUrl")}
                  uploading={uploadingPersonalStampFor === `classTeacher:${c.id}`}
                  onClick={() => triggerPersonalStampUpload("classTeacher", c.id)}
                />
                <button className="dc-btn dc-btn-secondary dc-btn-sm" onClick={() => startEditCt(c)}>Edit</button>
                <button className="dc-btn dc-btn-ghost dc-btn-sm ss-danger" onClick={() => deleteClassTeacher(c.id)}><Trash2 size={14} /></button>
              </>
            )}
          </div>
        ))}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr auto auto auto", gap: 8, marginTop: 16, alignItems: "center" }}>
          <select className="dc-select" value={newClassTeacher.className} onChange={(e) => setNewClassTeacher((n) => ({ ...n, className: e.target.value }))}>
            <option value="">Select a class…</option>
            {classes.map((cn) => <option key={cn} value={cn}>{cn}</option>)}
          </select>
          <input className="dc-input" placeholder="Rank / title" value={newClassTeacher.title} onChange={(e) => setNewClassTeacher((n) => ({ ...n, title: e.target.value }))} />
          {newClassTeacher.teacherId ? (
            <select className="dc-select" value={newClassTeacher.teacherId} onChange={(e) => setNewClassTeacher((n) => ({ ...n, teacherId: e.target.value, name: "" }))}>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              <option value="">— Type a name instead —</option>
            </select>
          ) : (
            <select
              className="dc-select" value=""
              onChange={(e) => e.target.value && setNewClassTeacher((n) => ({ ...n, teacherId: e.target.value, name: "" }))}
            >
              <option value="">Select a teacher…</option>
              {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}{t.subject ? ` — ${t.subject}` : ""}</option>)}
            </select>
          )}
          <SignatureThumb
            url={newClassTeacher.signatureUrl}
            onRemove={() => setNewClassTeacher((n) => ({ ...n, signatureUrl: "" }))}
            uploading={uploadingSignatureFor === "classTeacher:new"}
            onClick={() => triggerSignatureUpload("classTeacher", "new")}
            title="Upload signature (optional)"
          />
          <StampThumb
            url={newClassTeacher.stampUrl}
            onRemove={() => setNewClassTeacher((n) => ({ ...n, stampUrl: "" }))}
            uploading={uploadingPersonalStampFor === "classTeacher:new"}
            onClick={() => triggerPersonalStampUpload("classTeacher", "new")}
            title="Upload stamp (optional)"
          />
          <button className="dc-btn dc-btn-primary" onClick={addClassTeacher}><Plus size={15} /></button>
        </div>
        {!newClassTeacher.teacherId && (
          <input
            className="dc-input" style={{ marginTop: 8 }} placeholder="…or type a full name instead"
            value={newClassTeacher.name} onChange={(e) => setNewClassTeacher((n) => ({ ...n, name: e.target.value }))}
          />
        )}
      </div>
    </Screen>
  );
}
