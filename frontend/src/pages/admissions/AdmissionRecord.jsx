/* Admissions ▸ Register ▸ one student: full admission record, assign the admission number (if left for later),
   allocate / move / vacate the hostel bed (Boarding module) and edit the details. Opened with ?tab=register&id=. */
import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, PenLine, Hash, BedDouble, LogOut, IdCard, GraduationCap, Users, HeartPulse, UserRound } from "lucide-react";
import { Panel, Button, Badge, StatusCard, useConfirm } from "../../components/dashboard/DashboardKit";
import { resolvePhotoUrl } from "../../api";
import AdmissionForm from "../../components/admissions/AdmissionForm";
import { getAdmission, assignNumber, allocate, vacate, errMsg, hostelGenderLabel, fitsGender } from "../../components/admissions/admissionsApi";

const CSS = `
.rec-head { display: flex; gap: 16px; align-items: flex-start; flex-wrap: wrap; }
.rec-head img, .rec-head .ph { width: 84px; height: 104px; border-radius: 8px; object-fit: cover; border: 1px solid var(--border); flex-shrink: 0; background: var(--hover); }
.rec-head .ph { display: grid; place-items: center; color: var(--text-muted); }
.rec-name { font-size: 18px; font-weight: 600; margin: 0 0 6px; }
.rec-chips { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
.rec-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 13px; }
.rec-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr)); gap: 16px; align-items: start; }
.rec-dl { display: grid; grid-template-columns: max-content 1fr; gap: 7px 16px; margin: 0; font-size: 13.5px; }
.rec-dl dt { color: var(--text-muted); }
.rec-dl dd { margin: 0; font-weight: 500; word-break: break-word; }
.rec-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr)); gap: 10px; align-items: end; }
.rec-seg { display: inline-flex; gap: 4px; padding: 4px; background: var(--hover); border-radius: var(--radius-sm); }
`;

const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-KE", { dateStyle: "medium" }) : "");

function Dl({ rows }) {
  const shown = rows.filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== "");
  if (!shown.length) return <div className="dc-muted" style={{ fontSize: 13 }}>Nothing recorded yet.</div>;
  return (
    <dl className="rec-dl">
      {shown.map(([k, v]) => <React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}
    </dl>
  );
}

export default function AdmissionRecord({ id, meta, notify, go, refreshMeta }) {
  const askConfirm = useConfirm();
  const [s, setS] = useState(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState("");
  const [numMode, setNumMode] = useState("auto");
  const [manualNo, setManualNo] = useState("");
  const [asLogin, setAsLogin] = useState(true);
  const [bed, setBed] = useState({ hostel_id: "", room_id: "", bed_no: "" });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let alive = true;
    getAdmission(id).then((r) => { if (alive) { setS(r); setError(""); } }).catch((e) => { if (alive) setError(errMsg(e, "Could not load this student.")); });
    return () => { alive = false; };
  }, [id, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  if (error) return <StatusCard error title="Student not available" message={error}><Button Icon={ArrowLeft} onClick={() => go("register")}>Back to register</Button></StatusCard>;
  if (!s) return <StatusCard loading title="Loading student" />;

  const back = <Button size="sm" Icon={ArrowLeft} onClick={() => go("register")}>Register</Button>;

  if (editing) {
    return (
      <Panel title={`Edit ${s.name}`} desc="Admission number, photo and bed have their own actions on the record." actions={back} delay={0}>
        <AdmissionForm mode="edit" meta={meta} initial={{ ...s, yearOfStudy: s.yearOfStudy ? String(s.yearOfStudy) : "" }}
          onCancel={() => setEditing(false)}
          onSaved={(saved) => { setS(saved); setEditing(false); notify("Details saved"); refreshMeta(); }} />
      </Panel>
    );
  }

  const doAssign = async () => {
    setBusy("number");
    try {
      const r = await assignNumber(id, { mode: numMode, admissionNo: numMode === "manual" ? manualNo.trim() : undefined, useAsUsername: asLogin });
      notify(`Admission number ${r.admissionNo} assigned${r.usernameChanged ? "; it is now the login username" : ""}`);
      refreshMeta(); reload();
    } catch (e) { notify(errMsg(e), "error"); } finally { setBusy(""); }
  };
  const doAllocate = async () => {
    setBusy("bed");
    try {
      const a = await allocate(id, bed);
      notify(`Allocated ${a.hostel}, ${a.room}, bed ${a.bed_no}`);
      setBed({ hostel_id: "", room_id: "", bed_no: "" });
      refreshMeta(); reload();
    } catch (e) { notify(errMsg(e), "error"); } finally { setBusy(""); }
  };
  const doVacate = async () => {
    if (!(await askConfirm(`Free ${s.allocation.hostel}, ${s.allocation.room}, bed ${s.allocation.bed_no}?`, { confirmLabel: "Vacate bed", danger: true }))) return;
    setBusy("vacate");
    try { await vacate(id); notify("Bed vacated"); refreshMeta(); reload(); } catch (e) { notify(errMsg(e), "error"); } finally { setBusy(""); }
  };

  const hostels = (meta.hostels || []).filter((h) => h.active && fitsGender(h, s.gender));
  const hostel = hostels.find((h) => String(h.id) === String(bed.hostel_id));
  const room = hostel ? hostel.rooms.find((r) => String(r.id) === String(bed.room_id)) : null;
  const photo = resolvePhotoUrl(s.photoUrl);

  return (
    <div style={{ display: "grid", gap: 16 }}>
      <style>{CSS}</style>
      <Panel actions={<>{back}<Button size="sm" Icon={PenLine} onClick={() => setEditing(true)}>Edit details</Button></>} delay={0}>
        <div className="rec-head">
          {photo ? <img src={photo} alt={`${s.name}`} /> : <div className="ph" aria-label="No photo"><UserRound size={30} /></div>}
          <div style={{ minWidth: 0, flex: 1 }}>
            <h2 className="rec-name">{s.name}</h2>
            <div className="rec-chips">
              {s.pending ? <Badge tone="warning">No admission no.</Badge> : <span className="rec-mono">{s.admissionNo}</span>}
              <Badge>{s.studentClass || "No class"}</Badge>
              {s.gender && <Badge>{s.gender}</Badge>}
              <Badge tone={s.residence === "boarder" ? "info" : undefined}>{s.residence === "boarder" ? "Boarder" : "Day scholar"}</Badge>
              {s.status && s.status !== "active" && <Badge tone="danger">{s.status}</Badge>}
            </div>
            <div className="dc-muted" style={{ fontSize: 13, marginTop: 10 }}>
              Login username <span className="rec-mono" style={{ color: "var(--text)" }}>{s.username}</span>
              {s.admission_date && <> · Admitted {day(s.admission_date)}</>}{s.admitted_by && <> by {s.admitted_by}</>}
            </div>
          </div>
        </div>
      </Panel>

      {s.pending && (
        <Panel title="Assign admission number" Icon={Hash} desc="This student was admitted without a number." delay={1}>
          <div className="rec-form">
            <div className="dc-field">
              <span className="dc-field-label">Number</span>
              <div className="rec-seg" role="radiogroup" aria-label="Number">
                {[["auto", "Auto-generate"], ["manual", "Type it"]].map(([k, l]) => (
                  <Button key={k} size="sm" variant={numMode === k ? "secondary" : "ghost"} role="radio" aria-checked={numMode === k} onClick={() => setNumMode(k)}>{l}</Button>
                ))}
              </div>
            </div>
            {numMode === "auto"
              ? <div className="dc-field"><span className="dc-field-label">Next number</span><span className="rec-mono" style={{ padding: "9px 0" }}>{meta.nextNumber}</span></div>
              : <label className="dc-field"><span className="dc-field-label">Admission number</span><input className="dc-input" value={manualNo} onChange={(e) => setManualNo(e.target.value)} autoComplete="off" /></label>}
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13.5, paddingBottom: 9 }}>
              <input type="checkbox" checked={asLogin} onChange={(e) => setAsLogin(e.target.checked)} style={{ accentColor: "var(--primary)" }} />
              Use it as the login username
            </label>
            <div><Button variant="primary" Icon={Hash} loading={busy === "number"} disabled={!!busy || (numMode === "manual" && !manualNo.trim())} onClick={doAssign}>Assign</Button></div>
          </div>
        </Panel>
      )}

      {meta.boarding && (
        <Panel title="Hostel bed" Icon={BedDouble} delay={2}
          actions={s.allocation && <Button size="sm" variant="ghost" Icon={LogOut} loading={busy === "vacate"} disabled={!!busy} onClick={doVacate}>Vacate</Button>}>
          <div style={{ marginBottom: 14, fontSize: 14 }}>
            {s.allocation ? <><b>{s.allocation.hostel}</b>, {s.allocation.room}, bed {s.allocation.bed_no}</> : <span className="dc-muted">No bed allocated.</span>}
          </div>
          <div className="rec-form">
            <label className="dc-field">
              <span className="dc-field-label">{s.allocation ? "Move to hostel" : "Hostel"}</span>
              <select className="dc-select" value={bed.hostel_id} onChange={(e) => setBed({ hostel_id: e.target.value, room_id: "", bed_no: "" })}>
                <option value="">{hostels.length ? "Select" : "No matching hostel"}</option>
                {hostels.map((h) => <option key={h.id} value={h.id}>{h.name} ({hostelGenderLabel(h.gender)}) · {Math.max(0, h.capacity - h.occupied)} free</option>)}
              </select>
            </label>
            {hostel && (
              <label className="dc-field">
                <span className="dc-field-label">Room</span>
                <select className="dc-select" value={bed.room_id} onChange={(e) => setBed((b) => ({ ...b, room_id: e.target.value, bed_no: "" }))}>
                  <option value="">Any room</option>
                  {hostel.rooms.filter((r) => r.active).map((r) => <option key={r.id} value={r.id}>{r.name} · {r.freeBeds.length} free</option>)}
                </select>
              </label>
            )}
            {room && (
              <label className="dc-field">
                <span className="dc-field-label">Bed</span>
                <select className="dc-select" value={bed.bed_no} onChange={(e) => setBed((b) => ({ ...b, bed_no: e.target.value }))}>
                  <option value="">First free bed</option>
                  {room.freeBeds.map((n) => <option key={n} value={n}>Bed {n}</option>)}
                </select>
              </label>
            )}
            <div><Button variant="primary" Icon={BedDouble} loading={busy === "bed"} disabled={!!busy || !bed.hostel_id} onClick={doAllocate}>{s.allocation ? "Move" : "Allocate"}</Button></div>
          </div>
        </Panel>
      )}

      <div className="rec-grid">
        <Panel title="Identification" Icon={IdCard} delay={3}>
          <Dl rows={[["Date of birth", day(s.date_of_birth)], ["Birth certificate", s.birth_cert_no], ["National ID", s.national_id], ["UPI / NEMIS", s.upi_no],
            ["KNEC assessment no.", s.assessmentNumber], ["Nationality", s.nationality], ["Religion", s.religion], ["Phone", s.phone], ["Email", s.email]]} />
        </Panel>
        <Panel title="Admission" Icon={GraduationCap} delay={3}>
          <Dl rows={[["Class", s.studentClass], ["Year of study", s.yearOfStudy], ["Admission date", day(s.admission_date)], ["Previous school", s.previous_school],
            ["KCPE / KJSEA index", s.entry_index_no], ["Entry marks", s.entry_marks]]} />
        </Panel>
        <Panel title="Parent / guardian" Icon={Users} delay={4}>
          <Dl rows={[["Name", s.guardian1_name], ["Relationship", s.guardian1_relationship], ["Phone", s.guardian1_phone], ["Alt. phone", s.guardian1_alt_phone],
            ["Email", s.guardian1_email], ["ID no.", s.guardian1_id_no], ["Occupation", s.guardian1_occupation],
            ["Second contact", [s.guardian2_name, s.guardian2_relationship && `(${s.guardian2_relationship})`, s.guardian2_phone].filter(Boolean).join(" ")],
            ["Home", [s.home_address, s.sub_county, s.county].filter(Boolean).join(", ")]]} />
        </Panel>
        <Panel title="Health and notes" Icon={HeartPulse} delay={4}>
          <Dl rows={[["Blood group", s.blood_group], ["Medical conditions", s.medical_conditions], ["Allergies", s.allergies], ["Special needs", s.special_needs], ["Notes", s.notes]]} />
        </Panel>
      </div>
    </div>
  );
}
