/* Fees ▸ Billing — add fee items to whole classes and/or single students, and undo a batch. */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { FilePlus2, Plus, Trash2, History, X, AlertTriangle } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton, Switch } from "../../components/dashboard/DashboardKit";
import StudentPicker from "../../components/fees/StudentPicker";
import { FEES_BASE, kes, fmtDate, errMsg, todayISO } from "../../utils/studentFees";

const CSS = `
.fb-classes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr)); gap: 8px; }
.fb-check { display: flex; align-items: center; gap: 9px; padding: 9px 11px; border: 1px solid var(--border); border-radius: var(--radius-sm); cursor: pointer; font-size: 13.5px; color: var(--text); }
.fb-check:hover { border-color: var(--border-strong); }
.fb-check[data-on='true'] { border-color: var(--primary); background: var(--primary-tint); }
.fb-check input { accent-color: var(--primary); width: 15px; height: 15px; margin: 0; }
.fb-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.fb-chip { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 6px 0 10px; border-radius: 999px; border: 1px solid var(--border); font-size: 12.5px; color: var(--text); background: var(--card); }
.fb-chip button { width: 20px; height: 20px; border: 0; border-radius: 999px; background: transparent; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.fb-chip button:hover { background: var(--hover); color: var(--text); }
.fb-items { display: grid; gap: 8px; }
.fb-item { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 1fr) 150px 36px; gap: 8px; align-items: center; }
@media (max-width: 720px) { .fb-item { grid-template-columns: minmax(0, 1fr) 120px 36px; } .fb-item .fb-cat { display: none; } }
.fb-icon-btn { width: 36px; height: 36px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.fb-icon-btn:hover:not(:disabled) { color: var(--destructive); border-color: var(--border-strong); }
.fb-icon-btn:disabled { opacity: .4; cursor: not-allowed; }
.fb-sum { display: flex; flex-wrap: wrap; gap: 6px 20px; align-items: center; padding: 12px 14px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--hover); font-size: 13px; color: var(--text-secondary); }
.fb-sum b { color: var(--text); font-variant-numeric: tabular-nums; }
.fb-sec { font-size: 12.5px; font-weight: 600; color: var(--text-secondary); margin: 0 0 8px; }
.fb-amt { text-align: right; font-variant-numeric: tabular-nums; }
.fb-inline-row td { background: var(--hover); white-space: normal; }
`;

const blankItem = () => ({ description: "", category: "", amount: "" });

export default function FeesBilling({ notify }) {
  const [classes, setClasses] = useState([]);
  const [picked, setPicked] = useState([]);
  const [students, setStudents] = useState([]);
  const [items, setItems] = useState([{ description: "Tuition", category: "Tuition", amount: "" }]);
  const [term, setTerm] = useState("Term 1");
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [due, setDue] = useState("");
  const [notifyStudents, setNotifyStudents] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [batches, setBatches] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const [voidReason, setVoidReason] = useState("");

  const loadBatches = useCallback(async () => {
    try { const r = await API.get(`${FEES_BASE}/admin/charges/batches`); setBatches(Array.isArray(r.data) ? r.data : []); } catch { setBatches([]); }
  }, []);
  useEffect(() => {
    API.get(`${FEES_BASE}/admin/classes`).then((r) => setClasses(Array.isArray(r.data) ? r.data : [])).catch(() => {});
    loadBatches();
  }, [loadBatches]);

  const perStudent = useMemo(() => items.reduce((a, i) => a + (Number(i.amount) || 0), 0), [items]);
  const setItem = (idx, patch) => setItems((list) => list.map((x, i) => (i === idx ? { ...x, ...patch } : x)));

  async function submit(e) {
    e.preventDefault();
    setError("");
    const clean = items.map((i) => ({ ...i, description: i.description.trim(), amount: Number(i.amount) })).filter((i) => i.description || i.amount);
    if (!picked.length && !students.length) return setError("Pick at least one class or student.");
    if (!clean.length || clean.some((i) => !i.description || !i.amount)) return setError("Every fee item needs a description and an amount.");
    setBusy(true);
    try {
      const r = await API.post(`${FEES_BASE}/admin/charges`, {
        classes: picked, studentIds: students.map((s) => s.id),
        items: clean.map((i) => ({ description: i.description, category: i.category || undefined, amount: i.amount })),
        term: term || undefined, academic_year: year || undefined, due_date: due || undefined, notifyStudents,
      });
      notify(`Billed ${r.data.students} student${r.data.students === 1 ? "" : "s"} · ${kes(r.data.totalPerStudent)} each.`);
      setPicked([]); setStudents([]); setItems([blankItem()]);
      loadBatches();
    } catch (err) {
      setError(errMsg(err, "Couldn't add the charges."));
    } finally {
      setBusy(false);
    }
    return undefined;
  }

  async function voidBatch(b) {
    if (voidReason.trim().length < 3) return;
    try {
      const r = await API.post(`${FEES_BASE}/admin/charges/batches/${encodeURIComponent(b.batch_id)}/void`, { reason: voidReason.trim() });
      notify(`Removed ${r.data.voided} fee item${r.data.voided === 1 ? "" : "s"}.`);
      setVoiding(null); setVoidReason("");
      loadBatches();
    } catch (err) {
      notify(errMsg(err), "error");
    }
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <style>{CSS}</style>
      <Panel title="Bill students" Icon={FilePlus2} desc="Each student picked gets every item below. Students see the new items on their Fees page straight away.">
        <form onSubmit={submit} noValidate style={{ display: "grid", gap: 20 }}>
          <div>
            <p className="fb-sec">Classes</p>
            {classes.length === 0 ? <div className="dc-field-hint">No classes found.</div> : (
              <div className="fb-classes">
                {classes.map((c) => {
                  const on = picked.includes(c);
                  return (
                    <label key={c} className="fb-check" data-on={String(on)}>
                      <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== c) : [...p, c]))} />
                      {c}
                    </label>
                  );
                })}
              </div>
            )}
          </div>

          <div>
            <p className="fb-sec">Individual students (optional)</p>
            <StudentPicker value={null} onChange={(s) => s && !students.some((x) => x.id === s.id) && setStudents((l) => [...l, s])} placeholder="Add a student by name or admission no." />
            {students.length > 0 && (
              <div className="fb-chips">
                {students.map((s) => (
                  <span className="fb-chip" key={s.id}>{s.name} · {s.admissionNo}<button type="button" aria-label={`Remove ${s.name}`} onClick={() => setStudents((l) => l.filter((x) => x.id !== s.id))}><X size={12} /></button></span>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="fb-sec">Fee items</p>
            <div className="fb-items">
              {items.map((it, idx) => (
                <div className="fb-item" key={idx}>
                  <input className="dc-input" value={it.description} onChange={(e) => setItem(idx, { description: e.target.value })} placeholder="Description, e.g. Tuition" aria-label={`Item ${idx + 1} description`} maxLength={200} />
                  <input className="dc-input fb-cat" value={it.category} onChange={(e) => setItem(idx, { category: e.target.value })} placeholder="Vote head (optional)" aria-label={`Item ${idx + 1} vote head`} maxLength={60} />
                  <input className="dc-input" inputMode="decimal" value={it.amount} onChange={(e) => setItem(idx, { amount: e.target.value.replace(/[^\d.-]/g, "") })} placeholder="Amount" aria-label={`Item ${idx + 1} amount`} style={{ textAlign: "right" }} />
                  <button type="button" className="fb-icon-btn" aria-label={`Remove item ${idx + 1}`} disabled={items.length === 1} onClick={() => setItems((l) => l.filter((_, i) => i !== idx))}><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
            <div style={{ marginTop: 8 }}><Button size="sm" Icon={Plus} onClick={() => setItems((l) => [...l, blankItem()])}>Add item</Button></div>
            <div className="dc-field-hint" style={{ marginTop: 6 }}>A negative amount records a bursary or discount.</div>
          </div>

          <div className="dc-form-2">
            <label className="dc-field">
              <span className="dc-field-label">Term</span>
              <select className="dc-select" value={term} onChange={(e) => setTerm(e.target.value)}>
                {["Term 1", "Term 2", "Term 3", "Semester 1", "Semester 2", "Annual", ""].map((t) => <option key={t} value={t}>{t || "Not specified"}</option>)}
              </select>
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Academic year</span>
              <input className="dc-input" value={year} onChange={(e) => setYear(e.target.value.slice(0, 9))} placeholder="2026" />
            </label>
            <label className="dc-field">
              <span className="dc-field-label">Due date</span>
              <input className="dc-input" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
              <span className="dc-field-hint">{due && due < todayISO() ? "This date has passed, so the items count as overdue at once." : "Leave empty to make the items due immediately."}</span>
            </label>
            <div className="dc-field">
              <span className="dc-field-label">Tell the students</span>
              <div style={{ display: "flex", alignItems: "center", gap: 10, minHeight: 38 }}>
                <Switch checked={notifyStudents} onChange={setNotifyStudents} label="Notify students" />
                <span style={{ fontSize: 13, color: "var(--text-secondary)" }}>{notifyStudents ? "In-app notice to each student" : "No notice"}</span>
              </div>
            </div>
          </div>

          <div className="fb-sum">
            <span>Per student <b>{kes(perStudent)}</b></span>
            <span>Classes <b>{picked.length}</b></span>
            <span>Extra students <b>{students.length}</b></span>
          </div>
          {error && <div className="dc-field-hint" data-tone="danger" role="alert">{error}</div>}
          <div><Button type="submit" variant="primary" Icon={FilePlus2} loading={busy} disabled={busy}>Add charges</Button></div>
        </form>
      </Panel>

      <Panel title="Billing history" Icon={History} desc="Each submission is a batch. Removing a batch takes those items off every student in it." bodyStyle={{ padding: batches && batches.length ? 0 : undefined }}>
        {!batches ? <div style={{ display: "grid", gap: 10 }}><Skeleton h={34} /><Skeleton h={34} /></div> : batches.length === 0 ? (
          <EmptyState Icon={History} title="Nothing billed yet" />
        ) : (
          <div className="dc-table-wrap" style={{ border: 0, borderRadius: 0, maxHeight: 480 }}>
            <table className="dc-table" aria-label="Billing history">
              <thead><tr><th>Billed</th><th>Items</th><th>Term</th><th>Due</th><th className="fb-amt">Students</th><th className="fb-amt">Total billed</th><th>Status</th><th>By</th><th aria-label="Actions" /></tr></thead>
              <tbody>
                {batches.map((b) => (
                  <React.Fragment key={b.batch_id}>
                    <tr>
                      <td>{fmtDate(b.created_at)}</td>
                      <td>{b.description}{b.item_types > 1 ? <span className="dc-muted"> +{b.item_types - 1} more</span> : null}</td>
                      <td>{[b.term, b.academic_year].filter(Boolean).join(" ") || "—"}</td>
                      <td>{b.due_date ? fmtDate(b.due_date) : "—"}</td>
                      <td className="fb-amt">{b.students}</td>
                      <td className="fb-amt">{kes(b.total)}</td>
                      <td>{b.active === 0 ? <Badge tone="danger">Removed</Badge> : b.active < b.items ? <Badge tone="warning">Partly removed</Badge> : <Badge tone="success">Active</Badge>}</td>
                      <td>{b.created_by || "—"}</td>
                      <td style={{ textAlign: "right" }}>{b.active > 0 && <Button size="sm" variant="ghost" Icon={Trash2} onClick={() => { setVoiding(b.batch_id); setVoidReason(""); }}>Remove</Button>}</td>
                    </tr>
                    {voiding === b.batch_id && (
                      <tr className="fb-inline-row">
                        <td colSpan={9}>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                            <AlertTriangle size={15} color="var(--destructive)" />
                            <span style={{ fontSize: 13, fontWeight: 500 }}>Remove these items from {b.students} student{b.students === 1 ? "" : "s"}?</span>
                            <input className="dc-input" style={{ flex: 1, minWidth: 220 }} autoFocus value={voidReason} onChange={(e) => setVoidReason(e.target.value)} placeholder="Reason, e.g. wrong amount" aria-label="Reason" />
                            <Button size="sm" variant="danger" disabled={voidReason.trim().length < 3} onClick={() => voidBatch(b)}>Remove batch</Button>
                            <Button size="sm" onClick={() => setVoiding(null)}>Cancel</Button>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
