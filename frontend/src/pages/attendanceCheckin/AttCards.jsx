/* Check-in ▸ ID cards — link each RFID student ID card to a student, switch lost cards off,
   remove old ones. The card number can be tapped on the desk reader or typed. */
import React, { useCallback, useEffect, useRef, useState } from "react";
import { IdCard, Plus, Search, Trash2, CreditCard, AlertTriangle, X } from "lucide-react";
import API from "../../api";
import { Panel, Button, Badge, EmptyState, Skeleton, Switch, useConfirm } from "../../components/dashboard/DashboardKit";
import StudentSearch from "../../components/attendance/StudentSearch";
import { ATT_BASE, errMsg, fmtDateTime, normalizeUid, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.ac-grid { display: grid; grid-template-columns: minmax(300px, 400px) minmax(0, 1fr); gap: 20px; align-items: start; }
@media (max-width: 1000px) { .ac-grid { grid-template-columns: minmax(0, 1fr); } }
.ac-form { display: grid; gap: 14px; }
.ac-uid { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; letter-spacing: 0.04em; }
.ac-bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; padding: 0 20px 14px; }
.ac-search { position: relative; flex: 1 1 240px; }
.ac-search svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--text-muted); }
.ac-search .dc-input { padding-left: 34px; width: 100%; }
.ac-name { font-weight: 600; color: var(--text); }
.ac-sub { font-size: 12px; color: var(--text-muted); }
.ac-acts { display: flex; gap: 6px; justify-content: flex-end; align-items: center; }
`;

export default function AttCards({ notify, params }) {
  const ask = useConfirm();
  const [cards, setCards] = useState(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [uid, setUid] = useState(normalizeUid(params.get("uid") || ""));
  const [student, setStudent] = useState(null);
  const [label, setLabel] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const uidRef = useRef(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const r = await attGet(`${ATT_BASE}/cards`, { params: { search: search.trim() } });
      setCards(r.data || []);
    } catch (e) {
      setError(errMsg(e, "Cards could not be loaded."));
      setCards((c) => c || []);
    }
  }, [search]);
  useEffect(() => { const t = setTimeout(load, search ? 250 : 0); return () => clearTimeout(t); }, [load, search]);

  const assign = async (e) => {
    e && e.preventDefault();
    setFormError("");
    const u = normalizeUid(uid);
    if (!/^[0-9A-F]{4,40}$/.test(u)) { setFormError("Tap the card on the reader, or type its number (digits and letters A–F)."); uidRef.current && uidRef.current.focus(); return; }
    if (!student) { setFormError("Choose the student this card belongs to."); return; }
    setSaving(true);
    try {
      await API.post(`${ATT_BASE}/cards`, { uid: u, student_id: student.id, label: label.trim() });
      notify(`Card linked to ${student.name}`);
      setUid(""); setStudent(null); setLabel("");
      load();
      uidRef.current && uidRef.current.focus();
    } catch (err) {
      setFormError(errMsg(err, "The card could not be saved."));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c) => {
    setBusyId(c.id);
    try {
      await API.post(`${ATT_BASE}/cards/${c.id}/active`, { active: !c.active });
      notify(c.active ? "Card switched off" : "Card switched on");
      setCards((list) => list.map((x) => (x.id === c.id ? { ...x, active: !c.active } : x)));
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (c) => {
    if (!(await ask(`Remove card ${c.uid} from ${c.student.name}? Past check-ins stay on record.`, { confirmLabel: "Remove card", danger: true }))) return;
    setBusyId(c.id);
    try {
      await API.delete(`${ATT_BASE}/cards/${c.id}`);
      notify("Card removed");
      setCards((list) => list.filter((x) => x.id !== c.id));
    } catch (e) {
      notify(errMsg(e), "error");
    } finally {
      setBusyId(null);
    }
  };

  const activeCount = (cards || []).filter((c) => c.active).length;

  return (
    <div>
      <style>{CSS}</style>
      <div className="ac-grid">
        <Panel title="Link a card" Icon={Plus} desc="Tap the card on the desk reader, then choose the student.">
          <form className="ac-form" onSubmit={assign}>
            <label className="dc-field">
              <span className="dc-field-label">Card number</span>
              <div style={{ display: "flex", gap: 8 }}>
                <input
                  ref={uidRef}
                  className="dc-input ac-uid"
                  autoFocus
                  autoComplete="off"
                  value={uid}
                  placeholder="Tap the card on the reader"
                  onChange={(e) => setUid(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); setUid(normalizeUid(e.currentTarget.value)); } }}
                  style={{ flex: 1 }}
                />
                {uid && <Button type="button" variant="ghost" Icon={X} aria-label="Clear card number" onClick={() => { setUid(""); uidRef.current && uidRef.current.focus(); }} />}
              </div>
              <span className="dc-field-hint">Readers that show decimal numbers are fine; they match the same card.</span>
            </label>
            <div className="dc-field">
              <span className="dc-field-label">Student</span>
              <StudentSearch value={student} onChange={setStudent} />
            </div>
            <label className="dc-field">
              <span className="dc-field-label">Label (optional)</span>
              <input className="dc-input" maxLength={60} value={label} placeholder="e.g. Replacement card, 2026" onChange={(e) => setLabel(e.target.value)} />
            </label>
            {formError && <div className="dc-alert" role="alert" style={{ margin: 0 }}><AlertTriangle size={16} /><span>{formError}</span></div>}
            <div><Button type="submit" variant="primary" Icon={CreditCard} loading={saving}>Link card</Button></div>
          </form>
        </Panel>

        <Panel title="Student ID cards" Icon={IdCard} desc={cards ? `${activeCount} active of ${cards.length}` : undefined} bodyStyle={{ padding: 0 }}>
          <div className="ac-bar">
            <div className="ac-search"><Search size={15} /><input className="dc-input" value={search} placeholder="Search name, admission number or card" aria-label="Search cards" onChange={(e) => setSearch(e.target.value)} /></div>
          </div>
          {error && <div className="dc-alert" role="alert" style={{ margin: "0 20px 16px" }}><AlertTriangle size={16} /><span>{error}</span></div>}
          {!cards ? (
            <div style={{ padding: 20, display: "grid", gap: 10 }}><Skeleton h={18} /><Skeleton h={18} /><Skeleton h={18} /></div>
          ) : !cards.length ? (
            <div style={{ padding: "4px 20px 24px" }}><EmptyState Icon={IdCard} title={search ? "No card matches" : "No cards linked yet"} hint="Link each student's ID card so the office can scan it at the desk or gate." /></div>
          ) : (
            <div className="dc-table-wrap" style={{ maxHeight: 620 }}>
              <table className="dc-table" aria-label="Student ID cards">
                <thead><tr><th>Student</th><th>Class</th><th>Card</th><th>Status</th><th>Last scanned</th><th style={{ textAlign: "right" }}>Actions</th></tr></thead>
                <tbody>
                  {cards.map((c) => (
                    <tr key={c.id}>
                      <td><div className="ac-name">{c.student.name}</div><div className="ac-sub">{c.student.admissionNo}</div></td>
                      <td>{c.student.studentClass || "—"}</td>
                      <td><span className="ac-uid">{c.uid}</span>{c.label && <div className="ac-sub">{c.label}</div>}</td>
                      <td><Badge tone={c.active ? "success" : undefined}>{c.active ? "Active" : "Switched off"}</Badge></td>
                      <td>{c.last_seen_at ? fmtDateTime(c.last_seen_at) : <span className="dc-muted">Never</span>}</td>
                      <td>
                        <div className="ac-acts">
                          <Switch checked={c.active} disabled={busyId === c.id} onChange={() => toggle(c)} label={c.active ? `Switch off card for ${c.student.name}` : `Switch on card for ${c.student.name}`} title={c.active ? "Switch off (lost card)" : "Switch on"} />
                          <Button size="sm" variant="ghost" Icon={Trash2} aria-label={`Remove card ${c.uid}`} disabled={busyId === c.id} onClick={() => remove(c)} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
