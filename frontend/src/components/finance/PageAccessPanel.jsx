import React, { useEffect, useState, useMemo } from "react";
import { PAGES as ADMIN_PAGES } from "../../permissions";
import { NAV_GROUPS as STUDENT_NAV_GROUPS } from "../../pages/Student/StudentLayout";
import { NAV_GROUPS as TEACHER_NAV_GROUPS } from "../../pages/teacher/TeacherLayout";
import { COMPONENT_GROUPS, COMPONENT_DEPENDENCIES, ALWAYS_ON, ref, dependencyWarnings } from "../../config/componentAccess";

/* =========================================================================
   Finance -> "Page access": switch every component of every module on or off for one institution.
   Components are grouped by module (config/componentAccess.js). A component that others rely on is
   marked "Shared"; switching it off shows what stops working, and saving asks for an inline
   confirmation first (no popups, UI rules §2). Nothing is switched off automatically and no data is
   deleted. Switched-off pages vanish from the menus and cannot be opened by URL; the school's own admin
   cannot switch them back on. Talks to /api/finance/institutions/:tenantKey/pages (financeOnly).
========================================================================= */

const MODULE_LABEL = { core: "Core", exams: "Examinations", lms: "Learning (LMS)", attendance: "Attendance", fees: "Fees & Finance", boarding: "Boarding & Welfare", council: "Voting", practicum: "Practicum", timetable: "Timetabling", website: "School Website" };
const PORTAL_LABEL = { admin: "Admin", student: "Student", teacher: "Teacher" };

/* Pages a portal has that the map does not list yet still get a switch (an "Other" group), so a new page is never unreachable here. */
const flat = (groups) => groups.flatMap((g) => g.items.map((i) => ({ key: i.path, label: i.name })));
const PORTAL_PAGES = {
  admin: ADMIN_PAGES.map((p) => ({ key: p.key, label: p.label })),
  student: flat(STUDENT_NAV_GROUPS),
  teacher: flat(TEACHER_NAV_GROUPS),
};
const MAPPED = new Set(COMPONENT_GROUPS.flatMap((g) => g.items.map((i) => i.id)));
const OTHER = Object.entries(PORTAL_PAGES).flatMap(([portal, pages]) => pages
  .filter((p) => !MAPPED.has(ref(portal, p.key)))
  .map((p) => ({ portal, key: p.key, label: `${portal === "admin" ? "" : `${PORTAL_LABEL[portal]}: `}${p.label}`, id: ref(portal, p.key) })));
const GROUPS = OTHER.length ? [...COMPONENT_GROUPS, { module: "other", title: "Other pages", items: OTHER }] : COMPONENT_GROUPS;
const SHARED = new Set(COMPONENT_DEPENDENCIES.map((d) => d.id));

const cleanMap = (d = {}) => ({ admin: d.admin || [], student: d.student || [], teacher: d.teacher || [] });
const offIds = (m) => Object.entries(m).flatMap(([portal, keys]) => keys.map((k) => ref(portal, k)));

const CSS = `
.pa { background: var(--card); border: 1px solid var(--border); border-radius: 14px; padding: 20px; margin-bottom: 16px; }
.pa h3 { margin: 0 0 4px; font-size: 15px; }
.pa-sub { color: var(--text-muted); font-size: 13px; margin: 0 0 14px; line-height: 1.5; }
.pa-msg { padding: 10px 14px; border-radius: 10px; margin-bottom: 14px; font-size: 13px; }
.pa-msg[data-tone="ok"] { background: var(--success-tint); color: var(--success); }
.pa-msg[data-tone="error"] { background: var(--destructive-tint); color: var(--destructive); }
.pa-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-bottom: 14px; }
.pa-search { flex: 1 1 220px; padding: 8px 12px; border-radius: 10px; border: 1px solid var(--border); background: var(--bg); color: var(--text); font: inherit; font-size: 13px; }
.pa-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(330px, 1fr)); gap: 14px; margin-bottom: 16px; }
.pa-mod { background: var(--card-elevated); border: 1px solid var(--border); border-radius: 10px; padding: 14px; }
.pa-mod-head { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 4px; }
.pa-mod-head strong { font-size: 14px; }
.pa-mod-mod { font-size: 11.5px; color: var(--text-muted); }
.pa-count { font-size: 12px; color: var(--text-muted); white-space: nowrap; }
.pa-all { display: flex; gap: 6px; margin: 6px 0 8px; }
.pa-row { display: flex; align-items: center; gap: 8px; padding: 5px 0; font-size: 13px; cursor: pointer; }
.pa-row[data-locked="true"] { opacity: .6; cursor: not-allowed; }
.pa-row span.pa-name { flex: 1; min-width: 0; }
.pa-chip { font-size: 11px; padding: 1px 8px; border-radius: 999px; white-space: nowrap; border: 1px solid var(--border); color: var(--text-muted); }
.pa-chip[data-tone="warn"] { background: var(--warning-tint); color: var(--warning); border-color: transparent; }
.pa-chip[data-tone="off"] { background: var(--hover); }
.pa-warn { border: 1px solid var(--border); background: var(--warning-tint); border-radius: 10px; padding: 12px 14px; margin-bottom: 14px; }
.pa-warn h4 { margin: 0 0 6px; font-size: 13.5px; color: var(--warning); }
.pa-warn ul { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text); line-height: 1.55; }
.pa-warn li + li { margin-top: 6px; }
.pa-warn .pa-why { color: var(--text-secondary); }
.pa-btn { padding: 9px 16px; border-radius: 10px; border: 1px solid transparent; font-weight: 600; cursor: pointer; font-size: 13.5px; background: var(--primary); color: var(--card); }
.pa-btn[data-kind="ghost"] { border-color: var(--border); background: var(--card-elevated); color: var(--text-secondary); }
.pa-btn[data-kind="danger"] { background: var(--destructive); }
.pa-btn[data-size="sm"] { padding: 4px 10px; font-size: 12px; font-weight: 500; }
.pa-btn:disabled { opacity: .55; cursor: not-allowed; }
`;

export default function PageAccessPanel({ api, tenantKey }) {
  const [saved, setSaved] = useState(null);   // { admin:[off keys], student:[...], teacher:[...] }
  const [draft, setDraft] = useState(null);   // same shape, unsaved edits
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  const [notInPlan, setNotInPlan] = useState({ admin: [], student: [], teacher: [] });
  const [confirming, setConfirming] = useState(false);
  const [q, setQ] = useState("");

  useEffect(() => { // the parent remounts this panel per institution (key=tenantKey)
    let alive = true;
    api.get(`/finance/institutions/${tenantKey}/pages`)
      .then((r) => { if (alive) { const c = cleanMap(r.data?.disabled); setSaved(c); setDraft(c); setNotInPlan(cleanMap(r.data?.unlicensed)); } })
      .catch((err) => { if (alive) setMsg({ tone: "error", text: err.response?.data?.message || "Could not load page access" }); });
    return () => { alive = false; };
  }, [api, tenantKey]);

  const changes = useMemo(() => {
    if (!saved || !draft) return [];
    const out = [];
    for (const portal of ["admin", "student", "teacher"]) {
      const was = new Set(saved[portal]); const now = new Set(draft[portal]);
      for (const k of new Set([...was, ...now])) if (was.has(k) !== now.has(k)) out.push({ portal, page_key: k, enabled: !now.has(k) });
    }
    return out;
  }, [saved, draft]);

  // Warnings for what is switched off in the draft, keeping only those this edit made worse (newly off components).
  const warnings = useMemo(() => {
    if (!draft || !saved) return [];
    const before = new Set(offIds(saved));
    const nowOff = offIds(draft);
    return dependencyWarnings(nowOff).filter((w) => !before.has(w.id) || w.breaks.length);
  }, [draft, saved]);
  const newWarnings = useMemo(() => {
    if (!saved) return [];
    const before = new Set(offIds(saved));
    return warnings.filter((w) => !before.has(w.id));
  }, [warnings, saved]);

  const isOff = (c) => draft[c.portal].includes(c.key);
  const flip = (c) => { setConfirming(false); setDraft((d) => ({ ...d, [c.portal]: d[c.portal].includes(c.key) ? d[c.portal].filter((k) => k !== c.key) : [...d[c.portal], c.key] })); };
  const setGroup = (items, off) => {
    setConfirming(false);
    setDraft((d) => {
      const next = { ...d };
      for (const c of items) {
        if (ALWAYS_ON.has(c.id)) continue;
        const has = next[c.portal].includes(c.key);
        if (off && !has) next[c.portal] = [...next[c.portal], c.key];
        if (!off && has) next[c.portal] = next[c.portal].filter((k) => k !== c.key);
      }
      return next;
    });
  };

  const save = async () => {
    if (newWarnings.length && !confirming) { setConfirming(true); return; }
    setBusy(true); setMsg(null);
    try {
      const r = await api.put(`/finance/institutions/${tenantKey}/pages`, { changes });
      const c = cleanMap(r.data?.disabled);
      setSaved(c); setDraft(c); setConfirming(false);
      setMsg({ tone: "ok", text: `Saved ${changes.length} change(s). Users see them on their next page load.` });
    } catch (err) {
      setMsg({ tone: "error", text: err.response?.data?.message || "Could not save page access" });
    } finally { setBusy(false); }
  };

  const shown = (items) => (q ? items.filter((c) => c.label.toLowerCase().includes(q.toLowerCase())) : items);

  return (
    <div className="pa">
      <style>{CSS}</style>
      <h3>Page access</h3>
      <p className="pa-sub">
        Switch any component of any module on or off for this institution. Switched-off pages disappear from the Admin, Student and Teacher menus and cannot be opened,
        and the school cannot turn them back on. Components marked <b>Shared</b> are used by others; switching one off shows what stops working before you save. No data is deleted.
        To remove a whole module, use Modules &amp; plan.
      </p>

      {msg && <div className="pa-msg" data-tone={msg.tone} role={msg.tone === "error" ? "alert" : "status"}>{msg.text}</div>}

      {!draft ? <div className="pa-sub">Loading…</div> : (
        <>
          <div className="pa-bar">
            <input className="pa-search" placeholder="Find a component" aria-label="Find a component" value={q} onChange={(e) => setQ(e.target.value)} />
            <span className="pa-count">{offIds(draft).length} switched off</span>
          </div>

          {warnings.length > 0 && (
            <div className="pa-warn" role="status" aria-live="polite">
              <h4>{confirming ? "Confirm: these components stop working if you save" : "Switching these off affects other components"}</h4>
              <ul>
                {warnings.map((w) => (
                  <li key={w.id}>
                    <b>{w.label}</b> is off. <span className="pa-why">{w.reason}</span>
                    {w.breaks.length > 0 && <> These cannot work without it: {w.breaks.map((b) => b.label).join(", ")}.</>}
                    {w.note && <> {w.note}</>}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="pa-grid">
            {GROUPS.map((g) => {
              const items = shown(g.items);
              if (!items.length) return null;
              const on = g.items.filter((c) => !isOff(c)).length;
              return (
                <section key={`${g.module}-${g.title}`} className="pa-mod" aria-label={g.title}>
                  <div className="pa-mod-head">
                    <div><strong>{g.title}</strong>{g.module !== "other" && g.module !== "core" && <div className="pa-mod-mod">Module: {MODULE_LABEL[g.module] || g.module}</div>}{g.module === "core" && <div className="pa-mod-mod">Core (always in plan)</div>}</div>
                    <span className="pa-count">{on}/{g.items.length} on</span>
                  </div>
                  <div className="pa-all">
                    <button type="button" className="pa-btn" data-kind="ghost" data-size="sm" disabled={busy} onClick={() => setGroup(g.items, false)}>All on</button>
                    <button type="button" className="pa-btn" data-kind="ghost" data-size="sm" disabled={busy} onClick={() => setGroup(g.items, true)}>All off</button>
                  </div>
                  {items.map((c) => {
                    const locked = ALWAYS_ON.has(c.id);
                    const planOff = (notInPlan[c.portal] || []).includes(c.key);
                    const off = isOff(c);
                    return (
                      <label key={c.id} className="pa-row" data-locked={String(locked)}>
                        <input type="checkbox" checked={!off} disabled={locked || busy} onChange={() => flip(c)} />
                        <span className="pa-name">{c.label}{locked ? " (always on)" : ""}</span>
                        {SHARED.has(c.id) && <span className="pa-chip" data-tone={off ? "warn" : undefined} title="Other components rely on this one">Shared</span>}
                        {planOff && <span className="pa-chip" data-tone="off">Not in plan</span>}
                      </label>
                    );
                  })}
                </section>
              );
            })}
          </div>

          <div className="pa-bar" style={{ marginBottom: 0 }}>
            <button type="button" className="pa-btn" data-kind={confirming ? "danger" : undefined} disabled={busy || !changes.length} onClick={save}>
              {busy ? "Saving…" : confirming ? `Switch off anyway and save (${changes.length})` : `Save changes${changes.length ? ` (${changes.length})` : ""}`}
            </button>
            <button type="button" className="pa-btn" data-kind="ghost" disabled={busy || !changes.length} onClick={() => { setDraft(saved); setConfirming(false); }}>Discard</button>
            {confirming && <span className="pa-sub" style={{ margin: 0 }}>Nothing else is switched off for you; the pages listed above stay on but will not work properly.</span>}
          </div>
        </>
      )}
    </div>
  );
}
