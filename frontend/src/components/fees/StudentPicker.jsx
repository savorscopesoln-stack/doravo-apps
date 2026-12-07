/* Search-as-you-type student picker for the admin Fees screens (manual payment, matching a
   payment, billing single students). Uses GET /student-fees/admin/students?search=. */
import React, { useEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import API from "../../api";
import { FEES_BASE, kes } from "../../utils/studentFees";

const CSS = `
.sp { position: relative; min-width: 0; }
.sp-list { margin-top: 6px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--card); max-height: 260px; overflow: auto; }
.sp-item { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 12px; border: 0; border-bottom: 1px solid var(--border);
  background: transparent; color: var(--text); text-align: left; cursor: pointer; font: 400 13.5px/1.35 'Inter', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; }
.sp-item:last-child { border-bottom: 0; }
.sp-item:hover, .sp-item:focus-visible { background: var(--hover); outline: none; }
.sp-sub { font-size: 12px; color: var(--text-muted); }
.sp-picked { display: flex; align-items: center; justify-content: space-between; gap: 10px; min-height: 38px; padding: 6px 8px 6px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); background: var(--primary-tint); }
.sp-picked-name { font-size: 13.5px; font-weight: 500; color: var(--text); }
.sp-clear { width: 26px; height: 26px; border-radius: 6px; border: 0; background: transparent; color: var(--text-muted); display: grid; place-items: center; cursor: pointer; }
.sp-clear:hover { color: var(--text); background: var(--hover); }
`;

export default function StudentPicker({ value, onChange, placeholder = "Search name or admission no.", autoFocus, id }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    if (value || q.trim().length < 2) { setRows([]); return undefined; }
    const my = ++seq.current;
    setLoading(true);
    const t = setTimeout(async () => {
      try {
        const r = await API.get(`${FEES_BASE}/admin/students`, { params: { search: q.trim() } });
        if (my === seq.current) setRows((Array.isArray(r.data) ? r.data : []).slice(0, 12));
      } catch {
        if (my === seq.current) setRows([]);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [q, value]);

  if (value) {
    return (
      <div className="sp">
        <style>{CSS}</style>
        <div className="sp-picked">
          <div style={{ minWidth: 0 }}>
            <div className="sp-picked-name">{value.name}</div>
            <div className="sp-sub">{[value.admissionNo, value.studentClass, value.balance != null ? `Balance ${kes(value.balance)}` : null].filter(Boolean).join(" · ")}</div>
          </div>
          <button type="button" className="sp-clear" aria-label="Choose a different student" onClick={() => { onChange(null); setQ(""); }}><X size={15} /></button>
        </div>
      </div>
    );
  }

  return (
    <div className="sp">
      <style>{CSS}</style>
      <div className="dc-input-wrap">
        <Search size={15} />
        <input id={id} className="dc-input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} aria-label="Find student" autoComplete="off" />
      </div>
      {q.trim().length >= 2 && (
        <div className="sp-list" role="listbox" aria-label="Matching students">
          {loading && rows.length === 0 ? (
            <div className="sp-item" style={{ cursor: "default" }}><span className="sp-sub">Searching…</span></div>
          ) : rows.length === 0 ? (
            <div className="sp-item" style={{ cursor: "default" }}><span className="sp-sub">No student matches “{q.trim()}”.</span></div>
          ) : (
            rows.map((s) => (
              <button type="button" role="option" aria-selected="false" key={s.id} className="sp-item" onClick={() => onChange(s)}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: "block", fontWeight: 500 }}>{s.name}</span>
                  <span className="sp-sub">{[s.admissionNo, s.studentClass].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="sp-sub" style={{ whiteSpace: "nowrap" }}>{kes(s.balance)}</span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  );
}
