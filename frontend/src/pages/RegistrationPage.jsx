import React, { useState, useEffect } from "react";
import API from "../api";
import { PAGES } from "../permissions";
import {
  UserPlus, GraduationCap, Presentation, ShieldCheck, PenLine, Upload, Camera, FileSpreadsheet,
  CheckCircle2, AlertTriangle, Copy, X, Info,
} from "lucide-react";
import { Screen, PageHeader, Panel, Tabs, Button, Badge } from "../components/dashboard/DashboardKit";
import StudentAdmissionPanel from "../components/admissions/StudentAdmissionPanel";

const TYPE_TABS = [
  { key: "student", label: "Student", Icon: GraduationCap },
  { key: "teacher", label: "Teacher", Icon: Presentation },
  { key: "account", label: "Admin / sub-admin", Icon: ShieldCheck },
];

const ROLE_HELP = {
  sub_admin: "Can open only the pages ticked below.",
  sub_admin_2: "Can open only the pages ticked below.",
  module_admin: "Has every admin privilege (user management, records, approvals) but can only navigate to the pages ticked below.",
  admin: "Full access to every page.",
};

const isPageScopedRole = (r) => r === "sub_admin" || r === "sub_admin_2" || r === "module_admin";

/* ================= REGISTRATION PAGE ================= */
export default function RegistrationPage() {
  const [type, setType] = useState("student");
  const [mode, setMode] = useState("manual"); // manual | upload
  const [loading, setLoading] = useState(false);
  // { tone: "success" | "danger" | "warning", title, rows?: [label, value][], note? }
  const [message, setMessage] = useState(null);
  const [file, setFile] = useState(null);
  const [copied, setCopied] = useState(false);

  // Profile photo — required for manual student/teacher registration
  const [photo, setPhoto] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);

  const handlePhotoChange = (e) => {
    const f = e.target.files[0] || null;
    setPhoto(f);
    setPhotoPreview(f ? URL.createObjectURL(f) : null);
  };

  useEffect(() => {
    // Revoke the object URL when it's replaced/unmounted to avoid leaks
    return () => {
      if (photoPreview) URL.revokeObjectURL(photoPreview);
    };
  }, [photoPreview]);

  const [form, setForm] = useState({
    name: "",
    admissionNo: "",
    studentClass: "",
    gender: "",
    yearOfStudy: "",
    subject: "",
    phone: "",
    staffId: "",
    username: "",
    role: "sub_admin",
    permissions: [],
    email: "",
  });

  /* ================= HANDLERS ================= */
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

  const togglePermission = (key) => {
    setForm((f) => ({
      ...f,
      permissions: f.permissions.includes(key)
        ? f.permissions.filter((p) => p !== key)
        : [...f.permissions, key],
    }));
  };

  const handleFileChange = (e) => {
    setFile(e.target.files[0] || null);
  };

  const resetForm = () => {
    setForm({
      name: "",
      admissionNo: "",
      studentClass: "",
      gender: "",
      yearOfStudy: "",
      subject: "",
      phone: "",
      staffId: "",
      username: "",
      role: "sub_admin",
      permissions: [],
      email: "",
    });
    setPhoto(null);
    setPhotoPreview(null);
  };

  const switchType = (t) => {
    setType(t);
    if (t === "account") setMode("manual");
  };

  /* ================= VALIDATION ================= */
  const isValid = () => {
    if (type === "account") {
      if (!form.username || !form.role) return false;
      // Admins get full access automatically; any page-scoped tier
      // (either sub-admin, or module_admin) needs at least one page
      // picked now, since there's no separate step to grant access
      // later.
      if (isPageScopedRole(form.role) && form.permissions.length === 0) return false;
      return true;
    }

    if (!form.name) return false;

    // A profile photo is required for both student and teacher
    // registration — the account can't be created without one.
    if (!photo) return false;

    if (type === "student") {
      return (
        form.admissionNo &&
        form.studentClass &&
        form.gender &&
        form.yearOfStudy
      );
    }

    if (type === "teacher") {
      return form.subject && form.phone && form.staffId;
    }

    return false;
  };

  /* ================= SUBMIT ================= */
  const submit = async (e) => {
    e?.preventDefault();
    if (!isValid()) {
      setMessage({ tone: "warning", title: "Fill in all required fields." });
      return;
    }

    try {
      setLoading(true);
      setMessage(null);
      setCopied(false);

      if (type === "student") {
        const fd = new FormData();
        fd.append("name", form.name);
        fd.append("admissionNo", form.admissionNo);
        fd.append("studentClass", form.studentClass);
        fd.append("gender", form.gender);
        fd.append("yearOfStudy", form.yearOfStudy);
        fd.append("photo", photo);

        const res = await API.post("/register/student", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const { username, password } = res.data.credentials;
        setMessage({
          tone: "success",
          title: `${form.name} registered as a student`,
          rows: [["Username", username], ["Temporary password", password]],
          note: "They must change the password on first login.",
        });
      }

      if (type === "teacher") {
        const fd = new FormData();
        fd.append("name", form.name);
        fd.append("subject", form.subject);
        fd.append("phone", form.phone);
        fd.append("staffId", form.staffId);
        fd.append("photo", photo);

        const res = await API.post("/register/teacher", fd, {
          headers: { "Content-Type": "multipart/form-data" },
        });

        const { username, password } = res.data.credentials;
        setMessage({
          tone: "success",
          title: `${form.name} registered as a teacher`,
          rows: [["Username", username], ["Temporary password", password]],
          note: "They must change the password on first login.",
        });
      }

      if (type === "account") {
        const isPageScoped = isPageScopedRole(form.role);

        const res = await API.post("/register/user", {
          username: form.username,
          role: form.role,
          email: form.email,
          permissions: isPageScoped ? form.permissions : [],
        });

        const { username, password, role, permissions } = res.data.credentials;
        const rows = [["Role", role], ["Username", username], ["Temporary password", password]];
        if (isPageScopedRole(role)) rows.push(["Pages granted", (permissions || []).join(", ") || "none"]);
        setMessage({
          tone: "success",
          title: "Account created",
          rows,
          note: "Share the password with them directly. They must change it on first login.",
        });
      }

      resetForm();

    } catch (err) {
      console.error(err);
      setMessage({ tone: "danger", title: err.response?.data?.message || "Registration failed" });
    } finally {
      setLoading(false);
    }
  };

  /* ================= UPLOAD ================= */
  const uploadFile = async () => {
    if (!file) {
      setMessage({ tone: "warning", title: "Choose a file first." });
      return;
    }

    try {
      setLoading(true);
      setMessage(null);

      const formData = new FormData();
      formData.append("file", file);
      formData.append("type", type + "s"); // students / teachers

      const res = await API.post("/upload", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      setMessage({ tone: "success", title: `Uploaded ${res.data.inserted} ${type}s` });
      setFile(null);

    } catch (err) {
      console.error(err);
      setMessage({ tone: "danger", title: "Upload failed" });
    } finally {
      setLoading(false);
    }
  };

  const copyCredentials = async () => {
    if (!message?.rows) return;
    try {
      await navigator.clipboard.writeText(message.rows.map(([k, v]) => `${k}: ${v}`).join("\n"));
      setCopied(true);
    } catch { /* clipboard blocked */ }
  };

  const field = (name, label, props = {}) => (
    <label className="dc-field">
      <span className="dc-field-label">{label}</span>
      <input className="dc-input" name={name} value={form[name]} onChange={handleChange} {...props} />
    </label>
  );

  const ToneIcon = message?.tone === "success" ? CheckCircle2 : AlertTriangle;
  const toneColor = message?.tone === "success" ? "var(--success)" : message?.tone === "danger" ? "var(--destructive)" : "var(--warning)";

  return (
    <Screen>
      <PageHeader
        title="Registration"
        Icon={UserPlus}
        desc="Create student, teacher and staff accounts, one at a time or from a spreadsheet."
      />

      <Tabs value={type} onChange={switchType} tabs={TYPE_TABS} />

      {message && (
        <div className="dc-panel dc-rise" role={message.tone === "success" ? "status" : "alert"} style={{ padding: 16, marginBottom: 20, background: `var(--${message.tone === "danger" ? "destructive" : message.tone}-tint)`, borderColor: "transparent" }}>
          <div style={{ display: "flex", alignItems: "flex-start", gap: 10 }}>
            <ToneIcon size={18} color={toneColor} style={{ flexShrink: 0, marginTop: 1 }} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 600 }}>{message.title}</div>
              {message.rows && (
                <dl style={{ display: "grid", gridTemplateColumns: "max-content 1fr", gap: "4px 16px", margin: "10px 0 0", fontSize: 13.5 }}>
                  {message.rows.map(([k, v]) => (
                    <React.Fragment key={k}>
                      <dt className="dc-muted">{k}</dt>
                      <dd className="dc-num" style={{ margin: 0, fontWeight: 500, wordBreak: "break-all" }}>{v}</dd>
                    </React.Fragment>
                  ))}
                </dl>
              )}
              {message.note && <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 8 }}>{message.note}</div>}
            </div>
            <div style={{ display: "flex", gap: 6, flexShrink: 0 }}>
              {message.rows && <Button size="sm" Icon={copied ? CheckCircle2 : Copy} onClick={copyCredentials}>{copied ? "Copied" : "Copy"}</Button>}
              <Button size="sm" variant="ghost" Icon={X} aria-label="Dismiss" onClick={() => setMessage(null)} />
            </div>
          </div>
        </div>
      )}

      <div className="dc-grid dc-grid-main" style={{ alignItems: "start" }}>
        <div style={{ minWidth: 0 }}>
          {type !== "account" && (
            <div className="dc-seg" role="tablist" aria-label="Entry mode" style={{ display: "inline-flex", gap: 4, padding: 4, background: "var(--hover)", borderRadius: "var(--radius-sm)", marginBottom: 16 }}>
              {[["manual", "Manual entry", PenLine], ["upload", "Bulk upload", Upload]].map(([k, l, I]) => (
                <Button key={k} size="sm" variant={mode === k ? "secondary" : "ghost"} Icon={I} role="tab" aria-selected={mode === k} onClick={() => setMode(k)}>{l}</Button>
              ))}
            </div>
          )}

          {/* ================= MANUAL ================= */}
          {mode === "manual" && type === "student" && <StudentAdmissionPanel />}

          {mode === "manual" && type !== "student" && (
            <Panel
              title={type === "account" ? "New staff account" : `New ${type}`}
              desc={type === "account" ? "Login credentials are generated for you." : "All fields are required, including the photo."}
              delay={0}
            >
              <form onSubmit={submit} style={{ display: "grid", gap: 16 }}>
                {type !== "account" && (
                  <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
                    {photoPreview ? (
                      <img src={photoPreview} alt="Preview" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover", border: "1px solid var(--border)", flexShrink: 0 }} />
                    ) : (
                      <div style={{ width: 64, height: 64, borderRadius: "50%", border: "1px dashed var(--border-strong)", display: "grid", placeItems: "center", color: "var(--text-muted)", flexShrink: 0 }}>
                        <Camera size={20} />
                      </div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <label className="dc-btn dc-btn-secondary dc-btn-sm" style={{ cursor: "pointer" }}>
                        <Camera size={14} /> {photo ? "Change photo" : "Choose photo"}
                        <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handlePhotoChange} style={{ display: "none" }} />
                      </label>
                      <div className="dc-muted" style={{ fontSize: 12, marginTop: 6 }}>{photo ? photo.name : "JPG, PNG or WEBP. Required."}</div>
                    </div>
                  </div>
                )}

                {type !== "account" && field("name", "Full name", { autoComplete: "off" })}

                {type === "student" && (
                  <div className="dc-form-2">
                    {field("admissionNo", "Admission number")}
                    {field("studentClass", "Class")}
                    <label className="dc-field">
                      <span className="dc-field-label">Gender</span>
                      <select className="dc-select" name="gender" value={form.gender} onChange={handleChange}>
                        <option value="">Select</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </label>
                    {field("yearOfStudy", "Year of study", { inputMode: "numeric" })}
                  </div>
                )}

                {type === "teacher" && (
                  <div className="dc-form-2">
                    {field("subject", "Subject")}
                    {field("phone", "Phone", { type: "tel" })}
                    {field("staffId", "Staff ID")}
                  </div>
                )}

                {type === "account" && (
                  <>
                    <div className="dc-form-2">
                      {field("username", "Username", { autoComplete: "off" })}
                      {field("email", "Email (optional)", { type: "email" })}
                    </div>
                    <label className="dc-field">
                      <span className="dc-field-label">Role</span>
                      <select className="dc-select" name="role" value={form.role} onChange={handleChange}>
                        <option value="sub_admin">Sub admin</option>
                        <option value="sub_admin_2">Sub admin 2</option>
                        <option value="module_admin">Module admin</option>
                        <option value="admin">Admin</option>
                      </select>
                      <span className="dc-muted" style={{ fontSize: 12.5 }}>{ROLE_HELP[form.role]}</span>
                    </label>

                    {isPageScopedRole(form.role) && (
                      <fieldset style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: 14, margin: 0 }}>
                        <legend className="dc-field-label" style={{ padding: "0 6px" }}>
                          Pages this account can open <span className="dc-muted">({form.permissions.length} selected)</span>
                        </legend>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))", gap: 8 }}>
                          {PAGES.map((p) => (
                            <label key={p.key} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13.5, cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={form.permissions.includes(p.key)}
                                onChange={() => togglePermission(p.key)}
                                style={{ accentColor: "var(--primary)" }}
                              />
                              {p.label}
                            </label>
                          ))}
                        </div>
                        {form.permissions.length === 0 && (
                          <div className="dc-inline" data-tone="warning" style={{ marginTop: 12, fontSize: 12.5 }}>
                            <AlertTriangle size={14} color="var(--warning)" />
                            <span>Pick at least one page. Access can't be edited later without recreating the account.</span>
                          </div>
                        )}
                      </fieldset>
                    )}
                  </>
                )}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                  <Button type="button" variant="ghost" onClick={resetForm} disabled={loading}>Clear</Button>
                  <Button type="submit" variant="primary" Icon={UserPlus} loading={loading} disabled={loading || !isValid()}>
                    {loading ? "Saving…" : "Register"}
                  </Button>
                </div>
              </form>
            </Panel>
          )}

          {/* ================= UPLOAD ================= */}
          {mode === "upload" && type !== "account" && (
            <Panel title={`Upload ${type}s`} desc="Excel (.xlsx, .xls) or CSV, one row per person." delay={0}>
              <label
                style={{
                  display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 8,
                  padding: "36px 16px", border: "1px dashed var(--border-strong)", borderRadius: "var(--radius)",
                  background: file ? "var(--primary-tint)" : "var(--hover)", cursor: "pointer", textAlign: "center",
                }}
              >
                <FileSpreadsheet size={26} color={file ? "var(--primary)" : "var(--text-muted)"} />
                <span style={{ fontWeight: 500 }}>{file ? file.name : "Choose a spreadsheet"}</span>
                <span className="dc-muted" style={{ fontSize: 12.5 }}>{file ? `${(file.size / 1024).toFixed(1)} KB` : "Click to browse"}</span>
                <input type="file" accept=".xlsx,.xls,.csv" onChange={handleFileChange} style={{ display: "none" }} />
              </label>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 16 }}>
                {file && <Button variant="ghost" onClick={() => setFile(null)} disabled={loading}>Clear</Button>}
                <Button variant="primary" Icon={Upload} loading={loading} disabled={loading || !file} onClick={uploadFile}>
                  {loading ? "Uploading…" : "Upload file"}
                </Button>
              </div>
            </Panel>
          )}
        </div>

        <Panel title="Before you start" Icon={Info} delay={1}>
          <ul className="dc-list" style={{ margin: 0, padding: 0, listStyle: "none" }}>
            {(type === "account"
              ? [
                  ["Admin", "Full access to everything."],
                  ["Module admin", "Admin privileges, limited pages."],
                  ["Sub admin 1 / 2", "Limited privileges and pages."],
                  ["Passwords", "A temporary password is shown once after creation."],
                ]
              : type === "student"
              ? [
                  ["Full admission", "Class, hostel bed, IDs, parents and health in one form."],
                  ["Admission number", "Auto-generated, typed in, or assigned later from Admissions."],
                  ["Photo", "A passport photo is required."],
                  ["Credentials", "Username and temporary password appear here after saving."],
                  ["Bulk upload", "Excel or CSV, one row per student."],
                ]
              : [
                  ["Photo", "Every student and teacher needs a profile photo."],
                  ["Credentials", "Username and temporary password appear here after saving."],
                  ["First login", "The new user is asked to set their own password."],
                  ["Bulk upload", "Excel or CSV, one row per person."],
                ]
            ).map(([t, d]) => (
              <li key={t} className="dc-list-row" style={{ alignItems: "flex-start" }}>
                <div>
                  <div className="dc-list-title">{t}</div>
                  <div className="dc-list-sub">{d}</div>
                </div>
              </li>
            ))}
          </ul>
          {type === "account" && <div style={{ marginTop: 12 }}><Badge tone="warning">Page access is fixed once created</Badge></div>}
        </Panel>
      </div>
    </Screen>
  );
}
