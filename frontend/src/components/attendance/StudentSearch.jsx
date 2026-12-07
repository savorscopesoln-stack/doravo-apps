/* Pick a student by name or admission number (used when assigning ID cards). */
import React, { useEffect, useState } from "react";
import { Search, X, CreditCard } from "lucide-react";
import { Button } from "../dashboard/DashboardKit";
import { ATT_BASE, attGet } from "../../utils/attendanceCheckin";

const CSS = `
.ss { display: grid; gap: 8px; }
.ss-input { position: relative; }
.ss-input svg { position: absolute; left: 11px; top: 50%; transform: translateY(-50%); color: var(--text-muted); }
.ss-input .dc-input { padding-left: 34px; width: 100%; }
.ss-list { border: 1px solid var(--border); border-radius: 10px; overflow: hidden; background: var(--card); max-height: 260px; overflow-y: auto; }
.ss-item { display: flex; width: 100%; gap: 10px; align-items: center; padding: 9px 12px; border: 0; background: transparent; text-align: left; cursor: pointer; font-family: inherit; color: var(--text); }
.ss-item + .ss-item { box-shadow: inset 0 1px 0 var(--border); }
.ss-item:hover, .ss-item:focus-visible { background: var(--bg); outline: none; }
.ss-name { font-size: 13.5px; font-weight: 600; }
.ss-sub { font-size: 12px; color: var(--text-muted); }
.ss-picked { display: flex; align-items: center; gap: 10px; padding: 9px 12px; border: 1px solid var(--primary); background: var(--primary-tint); border-radius: 10px; }
.ss-empty { padding: 12px; font-size: 13px; color: var(--text-muted); }
`;

export default function StudentSearch({ value, onChange, autoFocus }) {
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (value || q.trim().length < 2) { setList([]); return undefined; }
    let live = true;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await attGet(`${ATT_BASE}/students`, { params: { search: q.trim(), limit: 12 } });
        if (live) setList(r.data || []);
      } catch { if (live) setList([]); } finally { if (live) setLoading(false); }
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [q, value]);

  if (value) {
    return (
      <div className="ss">
        <style>{CSS}</style>
        <div className="ss-picked">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="ss-name">{value.name}</div>
            <div className="ss-sub">{value.admissionNo} · {value.studentClass}{value.cardCount ? ` · already has ${value.cardCount} card${value.cardCount === 1 ? "" : "s"}` : ""}</div>
          </div>
          <Button size="sm" variant="ghost" Icon={X} aria-label="Choose another student" onClick={() => { onChange(null); setQ(""); }} />
        </div>
      </div>
    );
  }
  return (
    <div className="ss">
      <style>{CSS}</style>
      <div className="ss-input">
        <Search size={15} />
        <input className="dc-input" autoFocus={autoFocus} value={q} placeholder="Type a name or admission number" aria-label="Find student" onChange={(e) => setQ(e.target.value)} />
      </div>
      {q.trim().length >= 2 && (
        <div className="ss-list" role="listbox" aria-label="Students">
          {loading && !list.length ? <div className="ss-empty">Searching…</div> : !list.length ? <div className="ss-empty">No student found.</div> : list.map((s) => (
            <button type="button" role="option" aria-selected="false" className="ss-item" key={s.id} onClick={() => onChange(s)}>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="ss-name">{s.name}</div>
                <div className="ss-sub">{s.admissionNo} · {s.studentClass}</div>
              </div>
              {s.cardCount > 0 && <span className="ss-sub"><CreditCard size={12} /> {s.cardCount}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
