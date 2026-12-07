import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Info, RefreshCw } from "lucide-react";
import API from "../../api";

/* LMS coursework share in an assessment (backend: utils/lmsExamShare.js, /api/lms-exam-share).
   Final mark = paper % x (100 - share)/100 + LMS course total % x share/100.
   A student with no LMS mark gets 0 for the LMS part. Only shown when the school has the LMS module. */

const pctText = (v) => (v == null ? "—" : `${Math.round(Number(v) * 100) / 100}%`);
const hint = { fontSize: 12.5, color: "var(--text-muted)", margin: "4px 0 10px", lineHeight: 1.5 };
const label = { margin: "0 0 6px" };

function WeightInput({ value, onChange, disabled }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
      <input
        className="dc-input" type="number" min="1" max="99" step="1" inputMode="decimal"
        value={value} disabled={disabled} aria-label="LMS share (%)"
        onChange={(e) => onChange(e.target.value)}
        style={{ width: 110 }}
      />
      <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>
        % from the LMS · {value && Number(value) > 0 && Number(value) < 100 ? `${Math.round((100 - Number(value)) * 100) / 100}%` : "—"} from this paper
      </span>
    </div>
  );
}

/* ── CREATE form: switch + share. Each created assessment is linked to the LMS course(s) of its own
      subject and class automatically; the preview shows what that will be for a single subject/target. ── */
export function LmsShareCreateFields({ value, onChange, subject, classId, yearOfStudy }) {
  const on = !!value?.enabled;
  const [courses, setCourses] = useState(null);
  useEffect(() => {
    let live = true;
    if (!on || !subject || !(classId || yearOfStudy)) return () => { live = false; };
    API.get("/lms-exam-share/courses", { params: { subject, class_id: classId || undefined, year_of_study: yearOfStudy || undefined } })
      .then((r) => { if (live) setCourses(r.data?.courses || []); })
      .catch(() => { if (live) setCourses([]); });
    return () => { live = false; };
  }, [on, subject, classId, yearOfStudy]);
  const auto = (courses || []).filter((c) => c.auto);

  return (
    <div style={{ border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 14px", margin: "6px 0 14px" }}>
      <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: 14, fontWeight: 600, color: "var(--text)" }}>
        <input type="checkbox" checked={on} onChange={(e) => onChange({ ...value, enabled: e.target.checked, weight: value?.weight || "30" })} />
        Include LMS coursework in this assessment's mark
      </label>
      {on && (
        <div style={{ marginTop: 10 }}>
          <p className="dc-field-label" style={label}>LMS share</p>
          <WeightInput value={value?.weight ?? ""} onChange={(w) => onChange({ ...value, weight: w })} />
          <p style={hint}>
            The LMS part is each student's course total in the LMS (released items only, using the course's own
            weights). A student with no LMS mark gets 0 for that part.
          </p>
          {subject && (classId || yearOfStudy) ? (
            courses == null ? <p style={hint}>Looking for the LMS course…</p>
              : auto.length ? (
                <p style={{ ...hint, color: "var(--text-secondary)" }}>
                  Will be linked to: {auto.map((c) => `${c.title} (${c.class_name || "no class"}, ${c.academic_year})`).join(", ")}
                </p>
              ) : (
                <div className="dc-inline" data-tone="warning" style={{ marginTop: 6 }}>
                  <Info size={15} aria-hidden="true" />
                  <span className="dc-inline-text">No published LMS course of {subject} was found for this class. Create and publish it in the LMS, or link a course later under Edit.</span>
                </div>
              )
          ) : (
            <p style={hint}>Each assessment created is linked to the published LMS course of its own subject and class. You can check or change it later under Edit.</p>
          )}
        </div>
      )}
    </div>
  );
}

/* ── EDIT form: the full panel (share, linked courses, every student's LMS mark, refresh). ── */
export function LmsSharePanel({ eAssessmentId, showToast, bare = false }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [weight, setWeight] = useState("");
  const [picked, setPicked] = useState([]);
  const [busy, setBusy] = useState(false);

  const take = useCallback((d) => {
    setData(d);
    setWeight(d.lms_weight > 0 ? String(d.lms_weight) : "");
    setPicked(d.course_ids || []);
  }, []);

  useEffect(() => {
    let live = true;
    API.get(`/lms-exam-share/${eAssessmentId}`)
      .then((r) => { if (live) take(r.data); })
      .catch((err) => { if (live) setError(err?.response?.data?.message || "Could not load the LMS share."); });
    return () => { live = false; };
  }, [eAssessmentId, take]);

  const courses = useMemo(() => {
    const list = data?.courses || [];
    return [...list].sort((a, b) => (b.linked - a.linked) || (b.suggested - a.suggested) || (b.academic_year - a.academic_year) || String(a.title).localeCompare(String(b.title)));
  }, [data]);

  const run = async (fn, okMsg) => {
    setBusy(true);
    try {
      const r = await fn();
      take(r.data);
      const extra = r.data?.released_marks_updated ? ` ${r.data.released_marks_updated} released report-card mark(s) updated.` : "";
      showToast?.(`${r.data?.message || okMsg}${extra}`);
    } catch (err) {
      showToast?.(err?.response?.data?.message || "Could not save the LMS share.", "error");
    } finally { setBusy(false); }
  };
  const save = () => run(() => API.put(`/lms-exam-share/${eAssessmentId}`, { lms_weight: weight === "" ? 0 : Number(weight), course_ids: picked }), "Saved.");
  const switchOff = () => run(() => API.put(`/lms-exam-share/${eAssessmentId}`, { lms_weight: 0 }), "LMS share switched off.");
  const refresh = () => run(() => API.post(`/lms-exam-share/${eAssessmentId}/refresh`), "LMS marks refreshed.");
  const toggle = (id) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  if (error) return <p style={hint}>{error}</p>;
  if (!data) return <p style={hint}>Loading the LMS share…</p>;

  const on = data.lms_weight > 0;
  const canEdit = data.can_edit;
  const without = data.summary.students - data.summary.with_mark;

  return (
    <div style={bare ? undefined : { border: "1px solid var(--border)", borderRadius: "var(--radius-sm)", padding: "12px 14px", margin: "6px 0 14px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ fontSize: 14, fontWeight: 600, color: "var(--text)" }}>LMS coursework</span>
        <span className="dc-badge" data-tone={on ? "info" : undefined}>{on ? `LMS ${data.lms_weight}% · Paper ${data.paper_weight}%` : "Off: paper only"}</span>
      </div>
      <p style={hint}>
        Final mark = paper % x {on ? data.paper_weight : "(100 - share)"}% + LMS course total % x {on ? data.lms_weight : "share"}%.
        A student with no LMS mark gets 0 for the LMS part. Report cards and reports show the final mark.
      </p>
      {!canEdit && data.edit_note && (
        <div className="dc-inline" data-tone="info" style={{ marginTop: 0, marginBottom: 10 }}>
          <Info size={15} aria-hidden="true" /><span className="dc-inline-text">{data.edit_note}</span>
        </div>
      )}

      <p className="dc-field-label" style={label}>LMS share</p>
      <WeightInput value={weight} onChange={setWeight} disabled={!canEdit || busy} />

      <p className="dc-field-label" style={{ ...label, marginTop: 12 }}>Linked LMS course(s) · {data.assessment.subject}</p>
      {courses.length ? (
        <div style={{ display: "grid", gap: 6, marginBottom: 6 }}>
          {courses.map((c) => (
            <label key={c.id} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, color: "var(--text)", cursor: canEdit ? "pointer" : "default" }}>
              <input type="checkbox" checked={picked.includes(c.id)} disabled={!canEdit || busy} onChange={() => toggle(c.id)} />
              <span style={{ flex: 1, minWidth: 0 }}>
                {c.title} <span style={{ color: "var(--text-muted)" }}>· {c.code} · {c.class_name || "no class"} · {c.academic_year}{c.status === "archived" ? " · archived" : ""}</span>
              </span>
              {c.suggested && <span className="dc-badge" data-tone="success">This class</span>}
            </label>
          ))}
        </div>
      ) : (
        <p style={hint}>No published LMS course of {data.assessment.subject} yet. Create and publish one in the LMS (with this subject and class set on the course).</p>
      )}

      {canEdit && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "10px 0 4px" }}>
          <button type="button" className="dc-btn dc-btn-primary dc-btn-sm" disabled={busy} onClick={save}>Save LMS share</button>
          {on && <button type="button" className="dc-btn dc-btn-secondary dc-btn-sm" disabled={busy} onClick={refresh}><RefreshCw size={14} aria-hidden="true" /> Refresh LMS marks</button>}
          {on && <button type="button" className="dc-btn dc-btn-ghost dc-btn-sm" disabled={busy} onClick={switchOff}>Switch off</button>}
        </div>
      )}

      {on && (
        <>
          <p style={{ ...hint, marginTop: 10 }}>
            LMS marks last copied {data.pulled_at ? new Date(data.pulled_at).toLocaleString() : "never"}.
            {data.released_count
              ? " Marks are released: the LMS marks only change when someone presses Refresh, and refreshing updates the released marks too."
              : " They are copied again automatically just before the first mark is released."}
          </p>
          {without > 0 && (
            <div className="dc-inline" data-tone="warning" style={{ marginTop: 0, marginBottom: 10 }}>
              <Info size={15} aria-hidden="true" />
              <span className="dc-inline-text">{without} of {data.summary.students} student(s) have no LMS mark and will get 0 for the LMS part.</span>
            </div>
          )}
          <div className="dc-table-wrap">
            <table className="dc-table" aria-label="LMS coursework marks">
              <thead><tr><th>Student</th><th>Adm. no</th><th>Class</th><th style={{ textAlign: "right" }}>LMS mark</th></tr></thead>
              <tbody>
                {data.rows.map((r) => (
                  <tr key={r.student_id}>
                    <td>{r.name}</td>
                    <td>{r.admission_no || "—"}</td>
                    <td>{r.student_class || "—"}</td>
                    <td style={{ textAlign: "right", color: r.lms_percent == null ? "var(--text-muted)" : "var(--text)" }}>{r.lms_percent == null ? "None (0)" : pctText(r.lms_percent)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
