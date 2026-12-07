/* Admissions ▸ Register — every student with admission details, hostel bed and guardian contact.
   Filter by name / admission no. / guardian phone, class, hostel, or "number not assigned yet". Click a row to open the record. */
import React, { useEffect, useState } from "react";
import { Search, Hash, UserPlus } from "lucide-react";
import { Panel, Button, Badge, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import { listAdmissions, errMsg } from "../../components/admissions/admissionsApi";

const CSS = `
.ar-bar { display: grid; grid-template-columns: minmax(0, 1fr) 190px 190px auto; gap: 10px; margin-bottom: 14px; align-items: center; }
@media (max-width: 900px) { .ar-bar { grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); } .ar-bar > :first-child { grid-column: 1 / -1; } }
.ar-row { cursor: pointer; }
.ar-row:hover td { background: var(--hover); }
.ar-mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12.5px; }
.ar-total { margin-top: 12px; font-size: 12.5px; color: var(--text-muted); }
`;

const day = (d) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-KE", { dateStyle: "medium" }) : "—");

export default function AdmissionsRegister({ meta, go, params }) {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [cls, setCls] = useState("");
  const [hostel, setHostel] = useState("");
  const [pending, setPending] = useState(params.get("pending") === "1");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => { const t = setTimeout(() => setQ(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  useEffect(() => {
    let alive = true;
    listAdmissions({ search: q || undefined, class: cls || undefined, hostel: hostel || undefined, pending: pending ? 1 : undefined })
      .then((r) => { if (alive) { setRows(r); setError(""); } })
      .catch((e) => { if (alive) { setError(errMsg(e, "Could not load the register.")); setRows([]); } });
    return () => { alive = false; };
  }, [q, cls, hostel, pending]);

  const pendingCount = rows ? rows.filter((r) => r.pending).length : 0;

  return (
    <Panel title="Admissions register" desc="Click a student to see the full record, assign an admission number or change the hostel bed."
      actions={<Button size="sm" variant="primary" Icon={UserPlus} onClick={() => go("new")}>New admission</Button>} delay={0}>
      <style>{CSS}</style>
      <div className="ar-bar">
        <div className="dc-input-wrap">
          <Search size={15} />
          <input className="dc-input" aria-label="Search students" placeholder="Name, admission no., login or guardian phone" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <select className="dc-select" aria-label="Class" value={cls} onChange={(e) => setCls(e.target.value)}>
          <option value="">All classes</option>
          {(meta.classes || []).map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
        </select>
        {meta.boarding ? (
          <select className="dc-select" aria-label="Hostel" value={hostel} onChange={(e) => setHostel(e.target.value)}>
            <option value="">All residences</option>
            {(meta.hostels || []).map((h) => <option key={h.id} value={h.id}>{h.name}</option>)}
          </select>
        ) : <span />}
        <Button size="sm" variant={pending ? "secondary" : "ghost"} Icon={Hash} aria-pressed={pending} onClick={() => setPending((p) => !p)}>
          No admission no.
        </Button>
      </div>

      {error && <div className="dc-alert" role="alert">{error}</div>}
      {rows === null ? (
        <div style={{ display: "grid", gap: 8 }}>{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={34} />)}</div>
      ) : rows.length === 0 ? (
        <EmptyState title={pending ? "Every student has an admission number" : "No students found"} hint={pending ? "Students admitted with 'Assign later' appear here." : "Try another search or filter."} />
      ) : (
        <>
          <div className="dc-table-wrap" style={{ maxHeight: 620 }}>
            <table className="dc-table" aria-label="Admissions register">
              <thead>
                <tr><th>Admission no.</th><th>Name</th><th>Class</th><th>Gender</th><th>Residence</th><th>Guardian</th><th>Admitted</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="ar-row" tabIndex={0} onClick={() => go("register", { id: r.id })}
                    onKeyDown={(e) => { if (e.key === "Enter") go("register", { id: r.id }); }}>
                    <td>{r.pending ? <Badge tone="warning">Not assigned</Badge> : <span className="ar-mono">{r.admissionNo}</span>}</td>
                    <td style={{ fontWeight: 500 }}>{r.name}</td>
                    <td>{r.studentClass || "—"}</td>
                    <td>{r.gender || "—"}</td>
                    <td>{r.hostel ? `${r.hostel}, ${r.room}, bed ${r.bed_no}` : r.residence === "boarder" ? "Boarder (no bed)" : r.residence === "day" ? "Day scholar" : "—"}</td>
                    <td>{r.guardian1_name ? <>{r.guardian1_name}<div className="dc-muted" style={{ fontSize: 12 }}>{r.guardian1_phone}</div></> : "—"}</td>
                    <td>{day(r.admission_date)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="ar-total">{rows.length.toLocaleString()} student{rows.length === 1 ? "" : "s"}{pendingCount ? ` · ${pendingCount} without an admission number` : ""}</div>
        </>
      )}
    </Panel>
  );
}
