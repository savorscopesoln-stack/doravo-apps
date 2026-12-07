/* Fees ▸ Balances — every student's billed / paid / balance and lock state; open one for the
   full statement, lock override, reversals and voids. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Search, Users, AlertTriangle, ChevronRight, RefreshCw } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton } from "../../components/dashboard/DashboardKit";
import ExportButtons from "../../components/ExportButtons";
import { FEES_BASE, kes, fmtDate, errMsg } from "../../utils/studentFees";
import StudentFeeStatement from "./StudentFeeStatement";

const FILTERS = [
  { key: "all", label: "All students" },
  { key: "owing", label: "Owing" },
  { key: "overdue", label: "Overdue" },
  { key: "locked", label: "Features paused" },
  { key: "credit", label: "In credit" },
  { key: "clear", label: "Fully paid" },
];
const LIMIT = 400;

const CSS = `
.fs-bar { display: grid; grid-template-columns: minmax(0, 1fr) 200px 190px; gap: 10px; margin-bottom: 14px; }
@media (max-width: 760px) { .fs-bar { grid-template-columns: minmax(0, 1fr); } }
.fs-amt { text-align: right; font-variant-numeric: tabular-nums; }
.fs-neg { color: var(--success); }
.fs-sum { display: flex; flex-wrap: wrap; gap: 6px 18px; font-size: 12.5px; color: var(--text-muted); margin-top: 12px; }
.fs-sum b { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }
`;

export function accessBadge(r) {
  if (r.override && r.override.mode === "unlock" && r.lockReason === "unlocked_by_admin") return <Badge tone="info">Unlocked{r.override.until_date ? ` to ${fmtDate(r.override.until_date)}` : ""}</Badge>;
  if (r.locked) return <Badge tone="danger">{r.lockReason === "manual" ? "Locked by office" : "Paused"}</Badge>;
  return <Badge tone="success">Open</Badge>;
}

export default function FeesStudents({ notify, params, go }) {
  const [rows, setRows] = useState(null);
  const [classes, setClasses] = useState([]);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [klass, setKlass] = useState("");
  const filter = FILTERS.some((f) => f.key === params.get("filter")) ? params.get("filter") : "all";
  const openId = Number(params.get("student")) || null;

  const load = useCallback(async () => {
    try {
      const r = await API.get(`${FEES_BASE}/admin/students`, { params: { filter, class: klass || undefined } });
      setRows(Array.isArray(r.data) ? r.data : []);
      setError("");
    } catch (e) {
      setError(errMsg(e, "Couldn't load balances."));
    }
  }, [filter, klass]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { API.get(`${FEES_BASE}/admin/classes`).then((r) => setClasses(Array.isArray(r.data) ? r.data : [])).catch(() => {}); }, []);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows || [];
    return q ? list.filter((r) => `${r.name} ${r.admissionNo} ${r.phone || ""}`.toLowerCase().includes(q)) : list;
  }, [rows, search]);
  const totals = useMemo(() => shown.reduce((a, r) => ({ billed: a.billed + r.charged, paid: a.paid + r.paid, bal: a.bal + Math.max(0, r.balance) }), { billed: 0, paid: 0, bal: 0 }), [shown]);

  if (openId) {
    return <StudentFeeStatement studentId={openId} notify={notify} onClose={() => { go("students", { filter: filter === "all" ? undefined : filter }); load(); }} />;
  }

  const exportData = async () => ({
    head: ["Student", "Admission no.", "Class", "Billed", "Paid", "Balance", "Overdue", "Last paid", "Access"],
    body: shown.map((r) => [r.name, r.admissionNo, r.studentClass, r.charged, r.paid, r.balance, r.overdue, r.lastPaidAt ? fmtDate(r.lastPaidAt) : "", r.locked ? "Paused" : "Open"]),
  });

  return (
    <Panel
      title="Student balances"
      Icon={Users}
      desc="Balance = everything billed minus confirmed payments. Overdue counts only items past their due date and grace period."
      actions={<><Button size="sm" variant="ghost" Icon={RefreshCw} onClick={load}>Refresh</Button><ExportButtons title="Student fee balances" subtitle={FILTERS.find((f) => f.key === filter)?.label} getData={exportData} disabled={!rows} /></>}
    >
      <style>{CSS}</style>
      <div className="fs-bar">
        <div className="dc-input-wrap">
          <Search size={15} />
          <input className="dc-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, admission no. or phone" aria-label="Search students" />
        </div>
        <select className="dc-select" value={klass} onChange={(e) => setKlass(e.target.value)} aria-label="Class">
          <option value="">All classes</option>
          {classes.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <select className="dc-select" value={filter} onChange={(e) => go("students", { filter: e.target.value === "all" ? undefined : e.target.value })} aria-label="Show">
          {FILTERS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
        </select>
      </div>

      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span style={{ flex: 1 }}>{error}</span><Button size="sm" onClick={load}>Retry</Button></div>}

      {!rows ? (
        <div style={{ display: "grid", gap: 10 }}>{[0, 1, 2, 3, 4].map((i) => <Skeleton key={i} h={36} />)}</div>
      ) : shown.length === 0 ? (
        <EmptyState Icon={Users} title="No students here" hint={search ? "Try a different search." : "Change the filter, or bill a class first."} />
      ) : (
        <>
          <div className="dc-table-wrap" style={{ maxHeight: 560 }}>
            <table className="dc-table" aria-label="Student fee balances" data-no-export>
              <thead>
                <tr><th>Student</th><th>Class</th><th className="fs-amt">Billed</th><th className="fs-amt">Paid</th><th className="fs-amt">Balance</th><th className="fs-amt">Overdue</th><th>Last paid</th><th>Access</th><th aria-label="Open" /></tr>
              </thead>
              <tbody>
                {shown.slice(0, LIMIT).map((r) => (
                  <tr key={r.id} className="is-clickable" onClick={() => go("students", { filter: filter === "all" ? undefined : filter, student: r.id })}>
                    <td><div style={{ fontWeight: 500 }}>{r.name}</div><div className="dc-muted" style={{ fontSize: 12 }}>{r.admissionNo}</div></td>
                    <td>{r.studentClass || "—"}</td>
                    <td className="fs-amt">{kes(r.charged)}</td>
                    <td className="fs-amt">{kes(r.paid)}</td>
                    <td className={`fs-amt${r.balance < 0 ? " fs-neg" : ""}`} style={{ fontWeight: 600 }}>{r.balance < 0 ? `${kes(-r.balance)} CR` : kes(r.balance)}</td>
                    <td className="fs-amt">{r.overdue > 0 ? kes(r.overdue) : "—"}</td>
                    <td>{r.lastPaidAt ? fmtDate(r.lastPaidAt) : "—"}</td>
                    <td>{accessBadge(r)}</td>
                    <td style={{ textAlign: "right" }}>
                      <Button size="sm" variant="ghost" Icon={ChevronRight} aria-label={`Open ${r.name}`} onClick={(e) => { e.stopPropagation(); go("students", { filter: filter === "all" ? undefined : filter, student: r.id }); }} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="fs-sum">
            <span>{shown.length > LIMIT ? `Showing ${LIMIT} of ${shown.length}. Search or filter to narrow, or export for the full list.` : `${shown.length} student${shown.length === 1 ? "" : "s"}`}</span>
            <span>Billed <b>{kes(totals.billed)}</b></span>
            <span>Paid <b>{kes(totals.paid)}</b></span>
            <span>Owed <b>{kes(totals.bal)}</b></span>
          </div>
        </>
      )}
    </Panel>
  );
}
