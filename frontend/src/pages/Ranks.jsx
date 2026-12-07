/* =========================================================================
   RANKS — Staff & Users → Ranks.

   Admin-managed titles for teachers (Principal, Deputy Principal, Dean,
   HOD, Class teacher…) and students (School captain, Prefect, Class rep…).
   One rank per person, set with a simple form. Student council winners
   are listed automatically once an election's results are published.

   API: /api/ranks  (backend routes/ranks.js)
     GET  /titles?kind          POST /titles      PUT/DELETE /titles/:id
     GET  /holders?kind         PUT  /assign {kind, person_id, rank_id|null, note}
   Managing needs admin, or the Teachers page (teacher ranks) / Students page (student ranks).
========================================================================= */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, UserRound, GraduationCap, Plus, Save, Search, ArrowUp, ArrowDown, EyeOff, Eye, Trash2, Pencil, X, Vote } from "lucide-react";
import API from "../api";
import {
  Screen, PageHeader, Panel, Tabs, Button, Badge, EmptyState, Toast, MetricStrip, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";

const KINDS = [
  { key: "teacher", label: "Teachers", Icon: UserRound, people: "/teachers", numberLabel: "Staff no." },
  { key: "student", label: "Students", Icon: GraduationCap, people: "/students", numberLabel: "Admission no." },
];
const errMsg = (err, fb) => err?.response?.data?.message || fb;
const fmt = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—");

export default function Ranks() {
  return <ConfirmProvider><RanksInner /></ConfirmProvider>;
}

function RanksInner() {
  const askConfirm = useConfirm();
  const [kind, setKind] = useState("teacher");
  const [titles, setTitles] = useState([]);
  const [holders, setHolders] = useState([]);
  const [council, setCouncil] = useState([]);
  const [canManage, setCanManage] = useState(false);
  const [people, setPeople] = useState({ teacher: null, student: null });
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [filter, setFilter] = useState("");

  const K = KINDS.find((k) => k.key === kind);
  const notify = useCallback((msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [t, h] = await Promise.all([API.get("/ranks/titles", { params: { kind } }), API.get("/ranks/holders", { params: { kind } })]);
      setTitles(t.data?.titles || []);
      setHolders(h.data?.holders || []);
      setCouncil(h.data?.council || []);
      setCanManage(!!h.data?.can_manage);
    } catch (err) {
      notify(errMsg(err, "Could not load the ranks"), "error");
    } finally { setLoading(false); }
  }, [kind, notify]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    if (people[kind]) return;
    API.get(K.people).then((r) => setPeople((p) => ({ ...p, [kind]: r.data || [] }))).catch(() => setPeople((p) => ({ ...p, [kind]: [] })));
  }, [kind, K.people, people]);

  const activeTitles = titles.filter((t) => t.active);
  const shown = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return holders.filter((h) => !q || `${h.name} ${h.rank_name} ${h.number || ""} ${h.studentClass || ""}`.toLowerCase().includes(q));
  }, [holders, filter]);

  const clearRank = async (h) => {
    if (!(await askConfirm(`Remove the rank "${h.rank_name}" from ${h.name}?`, { confirmLabel: "Remove" }))) return;
    try {
      await API.put("/ranks/assign", { kind, person_id: h.person_id, rank_id: null });
      notify("Rank removed");
      load();
    } catch (err) { notify(errMsg(err, "Could not remove the rank"), "error"); }
  };

  return (
    <Screen>
      <style>{RK_CSS}</style>
      <Toast toast={toast} />
      <PageHeader title="Ranks" Icon={Award} desc="Positions held by teachers and students. Choose the titles, then give each person their rank." />

      <Tabs value={kind} onChange={(k) => { setKind(k); setFilter(""); }} tabs={KINDS.map((k) => ({ key: k.key, label: k.label, Icon: k.Icon }))} />
      <div style={{ height: 16 }} />

      <MetricStrip loading={loading} items={[
        { label: `${K.label} with a rank`, value: holders.length, Icon: K.Icon, foot: `${activeTitles.length} titles in use` },
        ...activeTitles.slice(0, 3).map((t) => ({ label: t.name, value: holders.filter((h) => h.rank_id === t.id).length, Icon: Award, foot: holders.filter((h) => h.rank_id === t.id).slice(0, 2).map((h) => h.name).join(", ") || "Nobody yet" })),
      ]} />
      <div style={{ height: 20 }} />

      <div className="rk-grid">
        <div className="rk-col">
          {canManage ? (
            <AssignForm kind={kind} K={K} titles={activeTitles} people={people[kind]} holders={holders} onSaved={load} notify={notify} />
          ) : (
            <Panel><div className="dc-inline" data-tone="info" style={{ marginTop: 0 }}>You can view ranks. Changing {kind} ranks needs the {kind === "teacher" ? "Teachers" : "Students"} page.</div></Panel>
          )}

          <Panel title={`${K.label} holding a rank`} Icon={Award} actions={
            <div className="rk-search"><Search size={14} /><input className="dc-input" placeholder="Search" value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Search rank holders" /></div>
          }>
            {loading ? <p className="dc-muted">Loading…</p> : shown.length === 0 ? (
              <EmptyState Icon={Award} title={holders.length ? "No matches" : "No ranks given yet"} hint={holders.length ? "Try a different search." : "Use the form above to give someone a rank."} />
            ) : (
              <div className="rk-table-wrap">
                <table className="dc-table" aria-label={`${K.label} ranks`}>
                  <thead><tr><th>Rank</th><th>Name</th><th>{K.numberLabel}</th>{kind === "student" && <th>Class</th>}<th>Note</th><th>Since</th>{canManage && <th />}</tr></thead>
                  <tbody>{shown.map((h) => (
                    <tr key={h.id}>
                      <td><Badge tone="info">{h.rank_name}</Badge></td>
                      <td><b>{h.name}</b></td>
                      <td>{h.number || "—"}</td>
                      {kind === "student" && <td>{h.studentClass || "—"}</td>}
                      <td className="rk-note">{h.note || ""}</td>
                      <td>{fmt(h.assigned_at)}<div className="dc-muted" style={{ fontSize: 12 }}>{h.assigned_by || ""}</div></td>
                      {canManage && <td><Button size="sm" Icon={X} onClick={() => clearRank(h)} aria-label={`Remove rank from ${h.name}`}>Remove</Button></td>}
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </Panel>

          {kind === "student" && (
            <Panel title="Elected council members" Icon={Vote} desc="Winners of each post in elections whose results have been published (Voting). Listed automatically.">
              {council.length === 0 ? <p className="dc-muted" style={{ margin: 0 }}>No published election results yet.</p> : (
                <div className="rk-table-wrap">
                  <table className="dc-table" aria-label="Elected council members">
                    <thead><tr><th>Post</th><th>Name</th><th>Class</th><th>Votes</th><th>Election</th></tr></thead>
                    <tbody>{council.map((c) => (
                      <tr key={`${c.election_id}-${c.post_id}-${c.student_id}`}>
                        <td><b>{c.post_title}</b>{c.tie && <Badge tone="warning" style={{ marginLeft: 6 }}>Tie</Badge>}</td>
                        <td>{c.name}<div className="dc-muted" style={{ fontSize: 12 }}>{c.admissionNo || ""}</div></td>
                        <td>{c.studentClass || "—"}</td>
                        <td className="dc-num">{c.votes}</td>
                        <td>{c.election_title}<div className="dc-muted" style={{ fontSize: 12 }}>{fmt(c.published_at)}</div></td>
                      </tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Panel>
          )}
        </div>

        <div className="rk-col">
          <TitlesPanel kind={kind} K={K} titles={titles} canManage={canManage} onChange={load} notify={notify} askConfirm={askConfirm} />
        </div>
      </div>
    </Screen>
  );
}

function AssignForm({ kind, K, titles, people, holders, onSaved, notify }) {
  const [q, setQ] = useState("");
  const [personId, setPersonId] = useState("");
  const [rankId, setRankId] = useState("");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => { setQ(""); setPersonId(""); setRankId(""); setNote(""); }, [kind]);

  const current = holders.find((h) => String(h.person_id) === String(personId));
  const matches = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t || !people) return [];
    return people.filter((p) => `${p.name} ${p.staffId || ""} ${p.admissionNo || ""} ${p.studentClass || ""}`.toLowerCase().includes(t)).slice(0, 8);
  }, [q, people]);
  const person = (people || []).find((p) => String(p.id) === String(personId));

  const pick = (p) => {
    setPersonId(p.id); setQ("");
    const h = holders.find((x) => String(x.person_id) === String(p.id));
    setRankId(h ? String(h.rank_id) : ""); setNote(h?.note || "");
  };

  const save = async () => {
    if (!personId) return notify(`Pick the ${kind}`, "error");
    if (!rankId) return notify("Pick a rank", "error");
    setSaving(true);
    try {
      await API.put("/ranks/assign", { kind, person_id: Number(personId), rank_id: Number(rankId), note });
      notify(`${person?.name || "Rank"} saved`);
      setPersonId(""); setRankId(""); setNote("");
      onSaved();
    } catch (err) { notify(errMsg(err, "Could not save the rank"), "error"); } finally { setSaving(false); }
  };

  return (
    <Panel title="Give a rank" Icon={Plus} desc={`Pick a ${kind}, choose the rank and save. Giving a new rank replaces the old one.`}>
      <div className="rk-form">
        <div className="rk-field" style={{ position: "relative" }}>
          <span className="dc-field-label">{kind === "teacher" ? "Teacher" : "Student"}</span>
          {person ? (
            <div className="rk-picked">
              <span><b>{person.name}</b> <span className="dc-muted">· {(kind === "teacher" ? person.staffId : person.admissionNo) || "—"}{person.studentClass ? ` · ${person.studentClass}` : ""}</span>
                {current && <div className="dc-muted" style={{ fontSize: 12 }}>Current rank: {current.rank_name}</div>}</span>
              <Button size="sm" Icon={X} onClick={() => setPersonId("")} aria-label="Change person" />
            </div>
          ) : (
            <>
              <input className="dc-input" placeholder={people == null ? "Loading…" : `Type a name or ${K.numberLabel.toLowerCase()}`} value={q} onChange={(e) => setQ(e.target.value)} disabled={people == null} aria-label={`Find ${kind}`} />
              {matches.length > 0 && (
                <div className="rk-matches" role="listbox">
                  {matches.map((p) => {
                    const h = holders.find((x) => String(x.person_id) === String(p.id));
                    return (
                      <button key={p.id} type="button" role="option" aria-selected="false" className="rk-match" onClick={() => pick(p)}>
                        <b>{p.name}</b>
                        <span className="dc-muted">{(kind === "teacher" ? p.staffId : p.admissionNo) || "—"}{p.studentClass ? ` · ${p.studentClass}` : ""}{h ? ` · ${h.rank_name}` : ""}</span>
                      </button>
                    );
                  })}
                </div>
              )}
              {q.trim() && matches.length === 0 && people != null && <div className="dc-muted" style={{ fontSize: 12.5, marginTop: 4 }}>No {kind} matches “{q}”.</div>}
            </>
          )}
        </div>
        <label className="rk-field">
          <span className="dc-field-label">Rank</span>
          <select className="dc-select" value={rankId} onChange={(e) => setRankId(e.target.value)}>
            <option value="">Select rank</option>
            {titles.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <label className="rk-field rk-field-wide">
          <span className="dc-field-label">Note (optional)</span>
          <input className="dc-input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder={kind === "teacher" ? "For example: HOD Sciences, from Term 1 2027" : "For example: Prefect, Simba House"} />
        </label>
      </div>
      <div className="rk-actions"><Button variant="primary" Icon={Save} onClick={save} loading={saving} disabled={!personId || !rankId}>Save rank</Button></div>
    </Panel>
  );
}

function TitlesPanel({ kind, K, titles, canManage, onChange, notify, askConfirm }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(null);
  const [editName, setEditName] = useState("");
  const [busy, setBusy] = useState(false);

  const call = async (fn, ok) => {
    setBusy(true);
    try { const r = await fn(); notify(r?.data?.message || ok); await onChange(); } catch (err) { notify(errMsg(err, "Could not save"), "error"); } finally { setBusy(false); }
  };
  const add = () => { if (!name.trim()) return; call(() => API.post("/ranks/titles", { kind, name: name.trim() }), "Rank added").then(() => setName("")); };
  const move = (i, dir) => {
    const a = titles[i]; const b = titles[i + dir];
    if (!a || !b) return;
    call(async () => {
      await API.put(`/ranks/titles/${a.id}`, { sort_order: b.sort_order });
      return API.put(`/ranks/titles/${b.id}`, { sort_order: a.sort_order === b.sort_order ? a.sort_order + dir : a.sort_order });
    }, "Order saved");
  };
  const remove = async (t) => {
    if (!(await askConfirm(t.holders > 0 ? `${t.holders} ${kind}(s) hold "${t.name}". It will be hidden from the list instead of deleted.` : `Delete the rank "${t.name}"?`, { confirmLabel: t.holders > 0 ? "Hide" : "Delete", danger: !t.holders }))) return;
    call(() => API.delete(`/ranks/titles/${t.id}`), "Rank deleted");
  };

  return (
    <Panel title={`${K.label.slice(0, -1)} rank titles`} Icon={Award} desc="The list people can be given, top rank first.">
      <div className="rk-titles">
        {titles.length === 0 && <p className="dc-muted" style={{ margin: 0 }}>No titles yet.</p>}
        {titles.map((t, i) => (
          <div key={t.id} className="rk-title" data-off={t.active ? undefined : "1"}>
            {editing === t.id ? (
              <>
                <input className="dc-input" value={editName} onChange={(e) => setEditName(e.target.value)} maxLength={80} aria-label="Rank title" autoFocus />
                <Button size="sm" variant="primary" Icon={Save} disabled={busy || !editName.trim()} onClick={() => call(() => API.put(`/ranks/titles/${t.id}`, { name: editName.trim() }), "Rank renamed").then(() => setEditing(null))}>Save</Button>
                <Button size="sm" Icon={X} onClick={() => setEditing(null)} aria-label="Cancel" />
              </>
            ) : (
              <>
                <span className="rk-title-name">{t.name}{!t.active && <Badge style={{ marginLeft: 6 }}>Hidden</Badge>}</span>
                <span className="dc-muted dc-num" style={{ fontSize: 12 }}>{t.holders} held</span>
                {canManage && (
                  <span className="rk-title-tools">
                    <button type="button" className="rk-icon" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${t.name} up`}><ArrowUp size={14} /></button>
                    <button type="button" className="rk-icon" disabled={busy || i === titles.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${t.name} down`}><ArrowDown size={14} /></button>
                    <button type="button" className="rk-icon" disabled={busy} onClick={() => { setEditing(t.id); setEditName(t.name); }} aria-label={`Rename ${t.name}`}><Pencil size={14} /></button>
                    <button type="button" className="rk-icon" disabled={busy} onClick={() => call(() => API.put(`/ranks/titles/${t.id}`, { active: !t.active }), t.active ? "Rank hidden" : "Rank shown")} aria-label={t.active ? `Hide ${t.name}` : `Show ${t.name}`}>{t.active ? <EyeOff size={14} /> : <Eye size={14} />}</button>
                    <button type="button" className="rk-icon" disabled={busy} onClick={() => remove(t)} aria-label={`Delete ${t.name}`}><Trash2 size={14} /></button>
                  </span>
                )}
              </>
            )}
          </div>
        ))}
      </div>
      {canManage && (
        <div className="rk-add">
          <input className="dc-input" placeholder={kind === "teacher" ? "New title, e.g. Games Master" : "New title, e.g. Library Prefect"} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} aria-label="New rank title" />
          <Button Icon={Plus} onClick={add} disabled={busy || !name.trim()}>Add</Button>
        </div>
      )}
    </Panel>
  );
}

const RK_CSS = `
.rk-grid{display:grid;gap:20px;grid-template-columns:minmax(0,2fr) minmax(min(100%,300px),1fr)}
@media (max-width:1000px){.rk-grid{grid-template-columns:1fr}}
.rk-col{display:grid;gap:20px;align-content:start;min-width:0}
.rk-form{display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr))}
.rk-field{display:grid;gap:5px;min-width:0}
.rk-field-wide{grid-column:1/-1}
.rk-actions{display:flex;justify-content:flex-end;margin-top:14px}
.rk-matches{position:absolute;left:0;right:0;top:100%;z-index:5;background:var(--card);border:1px solid var(--border);border-radius:var(--radius-sm);margin-top:4px;box-shadow:var(--shadow-md,0 6px 20px rgba(0,0,0,.08));max-height:280px;overflow:auto}
.rk-match{display:flex;flex-direction:column;align-items:flex-start;gap:2px;width:100%;text-align:left;border:0;border-bottom:1px solid var(--border);background:transparent;padding:8px 12px;font:inherit;font-size:13.5px;color:var(--text);cursor:pointer}
.rk-match:last-child{border-bottom:0}
.rk-match:hover,.rk-match:focus-visible{background:var(--hover)}
.rk-match .dc-muted{font-size:12px}
.rk-picked{display:flex;justify-content:space-between;align-items:center;gap:8px;border:1px solid var(--border);border-radius:var(--radius-sm);padding:8px 10px;background:var(--primary-tint)}
.rk-search{display:flex;align-items:center;gap:6px}
.rk-search svg{color:var(--text-muted)}
.rk-search .dc-input{width:200px}
.rk-table-wrap{overflow-x:auto}
.dc-table td.rk-note{min-width:160px;max-width:260px;white-space:normal}
.rk-titles{display:grid;gap:6px}
.rk-title{display:flex;align-items:center;gap:8px;border:1px solid var(--border);border-radius:var(--radius-sm);padding:7px 10px;min-height:40px}
.rk-title[data-off='1']{opacity:.65}
.rk-title .dc-input{flex:1;min-width:0}
.rk-title-name{flex:1;min-width:0;font-weight:500;font-size:13.5px}
.rk-title-tools{display:inline-flex;gap:2px}
.rk-icon{border:1px solid transparent;background:transparent;border-radius:6px;width:28px;height:28px;display:grid;place-items:center;color:var(--text-secondary);cursor:pointer}
.rk-icon:hover:not(:disabled){border-color:var(--border);background:var(--hover);color:var(--text)}
.rk-icon:disabled{opacity:.35;cursor:default}
.rk-add{display:flex;gap:8px;margin-top:12px}
.rk-add .dc-input{flex:1;min-width:0}
`;
