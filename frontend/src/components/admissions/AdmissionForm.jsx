/* Full student admission form (round 7). Used by Registration ▸ Student ▸ Manual entry and Admissions ▸ New admission.
   mode="create": photo (required), admission number Auto / Manual / Later, class, hostel bed (Boarding module), guardians,
   health. mode="edit": the same details without photo, number and bed (those have their own actions on the record page). */
import React, { useEffect, useMemo, useState } from "react";
import { Camera, UserPlus, Save, Hash, BedDouble, Users, HeartPulse, IdCard, GraduationCap, Info } from "lucide-react";
import { Button, Badge } from "../dashboard/DashboardKit";
import {
  EMPTY_ADMISSION, RELATIONSHIPS, BLOOD_GROUPS, KENYA_COUNTIES, yearFromClass, hostelGenderLabel, fitsGender,
  admit, updateAdmission, errMsg,
} from "./admissionsApi";

const CSS = `
.adm-form { display: grid; gap: 18px; }
.adm-sec { border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 16px; margin: 0; min-width: 0; }
.adm-sec > legend { padding: 0 6px; font-size: 13px; font-weight: 600; color: var(--text); display: inline-flex; align-items: center; gap: 6px; }
.adm-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 210px), 1fr)); gap: 14px; }
.adm-grid > .is-full { grid-column: 1 / -1; }
.adm-req::after { content: " *"; color: var(--destructive); }
.adm-seg { display: inline-flex; gap: 4px; padding: 4px; background: var(--hover); border-radius: var(--radius-sm); flex-wrap: wrap; }
.adm-num { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; min-height: 38px; }
.adm-num code { font: 600 14px/1 ui-monospace, SFMono-Regular, Menlo, monospace; padding: 8px 10px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); }
.adm-photo { display: flex; align-items: center; gap: 14px; }
.adm-photo img, .adm-photo .ph { width: 72px; height: 88px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border); flex-shrink: 0; }
.adm-photo .ph { border-style: dashed; display: grid; place-items: center; color: var(--text-muted); }
.adm-actions { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.adm-note { font-size: 12.5px; color: var(--text-muted); display: flex; gap: 6px; align-items: flex-start; }
`;

export default function AdmissionForm({ meta, mode = "create", initial = null, onSaved, onCancel }) {
  const editing = mode === "edit";
  const [f, setF] = useState(() => ({ ...EMPTY_ADMISSION, number_mode: meta?.settings?.default_mode || "auto", ...(initial || {}) }));
  const [photo, setPhoto] = useState(null);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const setClass = (e) => {
    const v = e.target.value;
    setF((s) => ({ ...s, studentClass: v, yearOfStudy: s.yearOfStudy || yearFromClass(v) }));
  };
  const setGender = (e) => {
    const v = e.target.value;
    setF((s) => ({ ...s, gender: v, hostel_id: "", room_id: "", bed_no: "" })); // hostels are gender-specific
  };

  const hostels = useMemo(() => (meta?.hostels || []).filter((h) => h.active), [meta]);
  const hostel = hostels.find((h) => String(h.id) === String(f.hostel_id)) || null;
  const rooms = hostel ? hostel.rooms.filter((r) => r.active) : [];
  const room = rooms.find((r) => String(r.id) === String(f.room_id)) || null;
  const classNames = (meta?.classes || []).map((c) => c.name);
  const hasClass = !f.studentClass || classNames.includes(f.studentClass);

  const missing = [];
  if (!f.name.trim()) missing.push("full name");
  if (!f.gender) missing.push("gender");
  if (!f.studentClass) missing.push("class");
  if (!f.yearOfStudy) missing.push("year of study");
  if (!f.guardian1_name.trim()) missing.push("parent / guardian name");
  if (!f.guardian1_phone.trim()) missing.push("parent / guardian phone");
  if (!editing && !photo) missing.push("passport photo");
  if (!editing && f.number_mode === "manual" && !f.admissionNo.trim()) missing.push("admission number");

  const submit = async (e) => {
    e.preventDefault();
    if (missing.length) { setError(`Still needed: ${missing.join(", ")}.`); return; }
    setSaving(true); setError("");
    try {
      if (editing) {
        const saved = await updateAdmission(initial.id, f);
        onSaved && onSaved(saved);
      } else {
        const fd = new FormData();
        Object.entries(f).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== "") fd.append(k, v); });
        if (f.residence !== "boarder") { fd.delete("hostel_id"); fd.delete("room_id"); fd.delete("bed_no"); }
        fd.append("photo", photo);
        const res = await admit(fd);
        onSaved && onSaved(res);
        setF({ ...EMPTY_ADMISSION, number_mode: meta?.settings?.default_mode || "auto" });
        setPhoto(null); setPreview(null);
      }
    } catch (err) {
      setError(errMsg(err, "The student could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const input = (k, label, props = {}) => (
    <label className={`dc-field${props.full ? " is-full" : ""}`}>
      <span className={`dc-field-label${props.required ? " adm-req" : ""}`}>{label}</span>
      <input className="dc-input" aria-label={label} value={f[k] ?? ""} onChange={set(k)} {...{ ...props, full: undefined, required: undefined }} />
    </label>
  );
  const select = (k, label, options, props = {}) => (
    <label className={`dc-field${props.full ? " is-full" : ""}`}>
      <span className={`dc-field-label${props.required ? " adm-req" : ""}`}>{label}</span>
      <select className="dc-select" aria-label={label} value={f[k] ?? ""} onChange={props.onChange || set(k)} disabled={props.disabled}>
        {props.placeholder !== false && <option value="">{props.placeholder || "Select"}</option>}
        {options.map((o) => (Array.isArray(o) ? <option key={o[0]} value={o[0]}>{o[1]}</option> : <option key={o} value={o}>{o}</option>))}
      </select>
    </label>
  );
  const area = (k, label, full = true) => (
    <label className={`dc-field${full ? " is-full" : ""}`}>
      <span className="dc-field-label">{label}</span>
      <textarea className="dc-input dc-textarea" rows={2} value={f[k] ?? ""} onChange={set(k)} />
    </label>
  );

  return (
    <form className="adm-form" onSubmit={submit} noValidate>
      <style>{CSS}</style>

      {/* ---------------- student ---------------- */}
      <fieldset className="adm-sec">
        <legend><IdCard size={15} /> Student</legend>
        {!editing && (
          <div className="adm-photo" style={{ marginBottom: 14 }}>
            {preview ? <img src={preview} alt="Passport photo preview" /> : <div className="ph"><Camera size={20} /></div>}
            <div style={{ minWidth: 0 }}>
              <label className="dc-btn dc-btn-secondary dc-btn-sm" style={{ cursor: "pointer" }}>
                <Camera size={14} /> {photo ? "Change photo" : "Choose passport photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" style={{ display: "none" }}
                  onChange={(e) => { const file = e.target.files[0] || null; setPhoto(file); setPreview(file ? URL.createObjectURL(file) : null); }} />
              </label>
              <div className="dc-muted" style={{ fontSize: 12, marginTop: 6 }}>{photo ? photo.name : "JPG, PNG or WEBP. Required."}</div>
            </div>
          </div>
        )}
        <div className="adm-grid">
          {input("name", "Full name", { required: true, autoComplete: "off", full: true })}
          {select("gender", "Gender", ["Male", "Female"], { required: true, onChange: setGender })}
          {input("date_of_birth", "Date of birth", { type: "date", max: new Date().toISOString().slice(0, 10) })}
          {input("birth_cert_no", "Birth certificate no.")}
          {input("national_id", "National ID no. (if 18+)")}
          {input("upi_no", "UPI / NEMIS no.")}
          {input("assessmentNumber", "KNEC assessment no.")}
          {input("nationality", "Nationality")}
          {input("religion", "Religion")}
          {input("phone", "Student phone (optional)", { type: "tel" })}
          {input("email", "Student email (optional)", { type: "email" })}
        </div>
      </fieldset>

      {/* ---------------- admission ---------------- */}
      <fieldset className="adm-sec">
        <legend><GraduationCap size={15} /> Admission</legend>
        <div className="adm-grid">
          {!editing ? (
            <div className="dc-field is-full">
              <span className="dc-field-label">Admission number</span>
              <div className="adm-num">
                <div className="adm-seg" role="radiogroup" aria-label="Admission number">
                  {[["auto", "Auto-generate"], ["manual", "Type it"], ["later", "Assign later"]].map(([k, l]) => (
                    <Button key={k} type="button" size="sm" variant={f.number_mode === k ? "secondary" : "ghost"} role="radio" aria-checked={f.number_mode === k}
                      onClick={() => setF((s) => ({ ...s, number_mode: k }))}>{l}</Button>
                  ))}
                </div>
                {f.number_mode === "auto" && <><code aria-label="Next admission number">{meta?.nextNumber || "—"}</code><span className="dc-muted" style={{ fontSize: 12.5 }}>Confirmed when you save.</span></>}
                {f.number_mode === "manual" && <input className="dc-input" style={{ maxWidth: 240 }} aria-label="Admission number" value={f.admissionNo} onChange={set("admissionNo")} placeholder="e.g. 4521" autoComplete="off" />}
                {f.number_mode === "later" && <span className="adm-note"><Hash size={14} /> A login ID is created now. When you assign the number later it becomes the username.</span>}
              </div>
            </div>
          ) : (
            <div className="dc-field is-full">
              <span className="dc-field-label">Admission number</span>
              <div>{initial?.admissionNo ? <code className="dc-num">{initial.admissionNo}</code> : <Badge tone="warning">Not assigned</Badge>}</div>
            </div>
          )}
          {input("admission_date", "Admission date", { type: "date" })}
          {classNames.length ? select("studentClass", "Class", hasClass ? classNames : [f.studentClass, ...classNames], { required: true, onChange: setClass })
            : input("studentClass", "Class", { required: true, onChange: setClass, placeholder: "e.g. Form 1 East" })}
          {select("yearOfStudy", "Year of study", Array.from({ length: 12 }, (_, i) => String(i + 1)), { required: true })}
          {input("previous_school", "Previous school")}
          {input("entry_index_no", "KCPE / KJSEA index no.")}
          {input("entry_marks", "Entry marks / grade")}
        </div>
      </fieldset>

      {/* ---------------- residence ---------------- */}
      <fieldset className="adm-sec">
        <legend><BedDouble size={15} /> Residence</legend>
        <div className="adm-grid">
          {select("residence", "Boarding status", [["day", "Day scholar"], ["boarder", "Boarder"]], { placeholder: false })}
          {!editing && f.residence === "boarder" && meta?.boarding && (
            <>
              {select("hostel_id", "Hostel", hostels.filter((h) => fitsGender(h, f.gender)).map((h) => [h.id, `${h.name} (${hostelGenderLabel(h.gender)}) · ${Math.max(0, h.capacity - h.occupied)} free`]),
                { placeholder: hostels.length ? "Choose later" : "No hostels set up", disabled: !hostels.length, onChange: (e) => setF((s) => ({ ...s, hostel_id: e.target.value, room_id: "", bed_no: "" })) })}
              {hostel && select("room_id", "Room", rooms.map((r) => [r.id, `${r.name} · ${r.freeBeds.length} of ${r.beds} free`]),
                { placeholder: "Any room (first free bed)", onChange: (e) => setF((s) => ({ ...s, room_id: e.target.value, bed_no: "" })) })}
              {room && select("bed_no", "Bed", room.freeBeds.map((b) => [b, `Bed ${b}`]), { placeholder: "First free bed" })}
            </>
          )}
        </div>
        {!editing && f.residence === "boarder" && !meta?.boarding && (
          <div className="adm-note" style={{ marginTop: 10 }}><Info size={14} /> Hostel allocation needs the Boarding & Welfare module. The student is recorded as a boarder.</div>
        )}
        {!editing && f.residence === "boarder" && meta?.boarding && f.gender === "" && hostels.length > 0 && (
          <div className="adm-note" style={{ marginTop: 10 }}><Info size={14} /> Choose the gender first to see the matching hostels.</div>
        )}
        {editing && <div className="adm-note" style={{ marginTop: 10 }}><Info size={14} /> Allocate, move or vacate the bed from the record page. Switching to Day scholar frees the bed.</div>}
      </fieldset>

      {/* ---------------- guardians ---------------- */}
      <fieldset className="adm-sec">
        <legend><Users size={15} /> Parent / guardian</legend>
        <div className="adm-grid">
          {input("guardian1_name", "Full name", { required: true })}
          {select("guardian1_relationship", "Relationship", RELATIONSHIPS, { placeholder: false })}
          {input("guardian1_phone", "Phone", { required: true, type: "tel", placeholder: "07XX XXX XXX" })}
          {input("guardian1_alt_phone", "Alternative phone", { type: "tel" })}
          {input("guardian1_email", "Email", { type: "email" })}
          {input("guardian1_id_no", "ID no.")}
          {input("guardian1_occupation", "Occupation")}
        </div>
        <div className="dc-field-label" style={{ margin: "16px 0 8px" }}>Second contact (optional)</div>
        <div className="adm-grid">
          {input("guardian2_name", "Full name")}
          {select("guardian2_relationship", "Relationship", RELATIONSHIPS)}
          {input("guardian2_phone", "Phone", { type: "tel" })}
        </div>
        <div className="dc-field-label" style={{ margin: "16px 0 8px" }}>Home</div>
        <div className="adm-grid">
          {select("county", "County", KENYA_COUNTIES)}
          {input("sub_county", "Sub-county")}
          {input("home_address", "Address / location", { full: true })}
        </div>
      </fieldset>

      {/* ---------------- health ---------------- */}
      <fieldset className="adm-sec">
        <legend><HeartPulse size={15} /> Health and notes</legend>
        <div className="adm-grid">
          {select("blood_group", "Blood group", BLOOD_GROUPS)}
          {area("medical_conditions", "Medical conditions")}
          {area("allergies", "Allergies")}
          {area("special_needs", "Special needs / disability")}
          {area("notes", "Other notes")}
        </div>
      </fieldset>

      {error && <div className="dc-alert" role="alert">{error}</div>}
      <div className="adm-actions">
        {onCancel && <Button type="button" variant="ghost" onClick={onCancel} disabled={saving}>Cancel</Button>}
        <Button type="submit" variant="primary" Icon={editing ? Save : UserPlus} loading={saving} disabled={saving}>
          {saving ? "Saving…" : editing ? "Save changes" : "Admit student"}
        </Button>
      </div>
    </form>
  );
}
