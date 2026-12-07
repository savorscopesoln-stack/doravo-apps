import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Award, AlertTriangle, CheckCircle2, Save, Users, RotateCcw } from "lucide-react";
import API from "../api";
import { Screen, PageHeader, Panel, Button, EmptyState, Skeleton, Tabs } from "../components/dashboard/DashboardKit";
import useInstitutionProfile from "../hooks/useInstitutionProfile";
import { CBE_CATALOG, periodOptions } from "../utils/institutionProfile";

/* =========================================================================
   CORE COMPETENCIES AND VALUES (CBE, KICD)
   The class teacher (teacher portal: /teacher/competencies) or the office
   (/competencies, page "Reports") rates every learner each term on the seven
   core competencies and the eight national values (EE / ME / AE / BE), and
   may add a co-curricular note and a class teacher's remark. They print on
   the report card.

   Three views of the same class and term:
     Rate by item  pick one competency or value, tap a level down the list
                   (tap the same level again to clear it)
     Overview      every rating in one table (the office gets PDF / CSV)
     Notes         co-curricular activities and the class teacher's remark
   Nothing is saved until "Save changes"; the server checks the class teacher
   and the levels (routes/competencies.js).
========================================================================= */

const CSS = `
.cr-pick { display: flex; gap: 14px; flex-wrap: wrap; align-items: flex-end; }
.cr-pick .dc-field { flex: 1 1 200px; }
.cr-pick .dc-field.cr-narrow { flex: 0 1 140px; }
.cr-items { display: flex; flex-direction: column; gap: 12px; }
.cr-items-group { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.cr-items-label { font-size: 12px; font-weight: 600; color: var(--text-muted); text-transform: uppercase; letter-spacing: .04em; min-width: 132px; }
.cr-chip { border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); border-radius: 999px; padding: 6px 12px; font: inherit; font-size: 13px; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
.cr-chip:hover { border-color: var(--border-strong); color: var(--text); }
.cr-chip.is-on { border-color: var(--primary); background: var(--primary-tint); color: var(--primary); font-weight: 600; }
.cr-chip small { margin-left: 6px; color: var(--text-muted); font-weight: 500; }
.cr-levels { display: inline-flex; gap: 6px; }
.cr-lv { min-width: 44px; height: 32px; border-radius: 8px; border: 1px solid var(--border); background: var(--card); color: var(--text-secondary); font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; transition: background-color .15s ease, border-color .15s ease, color .15s ease; }
.cr-lv:hover { border-color: var(--border-strong); color: var(--text); }
.cr-lv[data-on="EE"] { background: var(--success-tint); border-color: var(--success); color: var(--success); }
.cr-lv[data-on="ME"] { background: var(--info-tint); border-color: var(--info); color: var(--info); }
.cr-lv[data-on="AE"] { background: var(--warning-tint); border-color: var(--warning); color: var(--warning); }
.cr-lv[data-on="BE"] { background: var(--destructive-tint); border-color: var(--destructive); color: var(--destructive); }
.cr-tag { display: inline-block; min-width: 30px; text-align: center; padding: 2px 6px; border-radius: 6px; font-size: 12px; font-weight: 600; border: 1px solid var(--border); color: var(--text-muted); }
.cr-tag[data-l="EE"] { background: var(--success-tint); border-color: transparent; color: var(--success); }
.cr-tag[data-l="ME"] { background: var(--info-tint); border-color: transparent; color: var(--info); }
.cr-tag[data-l="AE"] { background: var(--warning-tint); border-color: transparent; color: var(--warning); }
.cr-tag[data-l="BE"] { background: var(--destructive-tint); border-color: transparent; color: var(--destructive); }
.cr-tablewrap { overflow-x: auto; }
.cr-bar { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; justify-content: space-between; }
.cr-bar-left { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font-size: 13px; color: var(--text-secondary); }
.cr-legend { font-size: 12.5px; color: var(--text-muted); margin: 10px 0 0; }
.cr-ok { display: flex; gap: 8px; align-items: center; padding: 10px 14px; border-radius: 10px; background: var(--success-tint); color: var(--success); font-size: 13px; }
.dc-table td.cr-note { white-space: normal; min-width: 260px; }
.cr-note .dc-input { width: 100%; }
.cr-mute { color: var(--text-muted); }
`;

const BASE_ITEMS = [
  ...CBE_CATALOG.competencies.map(([code, label]) => ({ code, label, group: "Core competencies" })),
  ...CBE_CATALOG.values.map(([code, label]) => ({ code, label, group: "Values" })),
];
const PCI_GROUP = "Pertinent and contemporary issues";
const LEVELS = CBE_CATALOG.levels.map(([code, label]) => ({ code, label }));
const abbr = (label) => label.split(/\s+and\s+|\s+/).filter(Boolean).map((w) => w[0].toUpperCase()).join("").slice(0, 4);
const thisYear = new Date().getFullYear();

export default function CompetencyRatings() {
  const profile = useInstitutionProfile();
  const T = profile.terms;
  const terms = periodOptions(profile);

  const [classes, setClasses] = useState(null);
  const [office, setOffice] = useState(false);
  const [raters, setRaters] = useState("class_teacher");
  const [className, setClassName] = useState("");
  const [year, setYear] = useState(String(thisYear));
  const [term, setTerm] = useState(terms[0]);
  const [view, setView] = useState("rate");
  const [itemCode, setItemCode] = useState(BASE_ITEMS[0].code);

  const [data, setData] = useState(null); // { students, ratings, notes }
  const [ratings, setRatings] = useState({});
  const [notes, setNotes] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  useEffect(() => {
    let off = false;
    API.get("/competencies/classes")
      .then((r) => { if (off) return; setClasses(r.data?.classes || []); setOffice(!!r.data?.office); setRaters(r.data?.raters || "class_teacher"); if (r.data?.classes?.length) setClassName(r.data.classes[0]); })
      .catch((e) => { if (!off) { setClasses([]); setError(e.response?.data?.message || "Could not load your classes."); } });
    return () => { off = true; };
  }, []);

  const load = useCallback(async () => {
    if (!className || !year || !term) return;
    setLoading(true); setError(""); setSaved("");
    try {
      const r = await API.get("/competencies", { params: { className, year, term } });
      setData(r.data);
      setRatings(JSON.parse(JSON.stringify(r.data.ratings || {})));
      setNotes(JSON.parse(JSON.stringify(r.data.notes || {})));
    } catch (e) {
      setData(null);
      setError(e.response?.data?.message || "Could not load the ratings.");
    } finally { setLoading(false); }
  }, [className, year, term]);
  useEffect(() => { load(); }, [load]);

  const students = useMemo(() => data?.students || [], [data]);
  // The school's Curriculum setup decides whether PCIs are rated items, one note line, or not used.
  const ITEMS = useMemo(() => [...BASE_ITEMS, ...((data?.catalog?.pcis) || []).map((x) => ({ code: x.code, label: x.label, group: PCI_GROUP }))], [data]);
  const groups = useMemo(() => [...new Set(ITEMS.map((i) => i.group))], [ITEMS]);
  const pciNote = !!data?.catalog?.notes?.some((n) => n.code === "pci_note");
  const NOTE_CODES = useMemo(() => ["co_curricular", "teacher_remark", ...(pciNote ? ["pci_note"] : [])], [pciNote]);

  /* Changes against what the server sent. */
  const changes = useMemo(() => {
    if (!data) return [];
    const out = [];
    students.forEach((s) => {
      const sid = String(s.id);
      const before = data.ratings?.[sid] || {};
      const now = ratings[sid] || {};
      ITEMS.forEach(({ code }) => { if ((before[code] || null) !== (now[code] || null)) out.push({ studentId: s.id, itemCode: code, level: now[code] || null }); });
      const nb = data.notes?.[sid] || {};
      const nn = notes[sid] || {};
      NOTE_CODES.forEach((code) => {
        if ((nb[code] || "").trim() !== (nn[code] || "").trim()) out.push({ studentId: s.id, itemCode: code, note: (nn[code] || "").trim() });
      });
    });
    return out;
  }, [data, students, ratings, notes, ITEMS, NOTE_CODES]);

  const setLevel = (sid, code, level) => {
    setSaved("");
    setRatings((prev) => {
      const row = { ...(prev[sid] || {}) };
      if (row[code] === level) delete row[code]; else row[code] = level;
      return { ...prev, [sid]: row };
    });
  };
  const fillEmpty = (level) => {
    setSaved("");
    setRatings((prev) => {
      const next = { ...prev };
      students.forEach((s) => { const sid = String(s.id); const row = { ...(next[sid] || {}) }; if (!row[itemCode]) row[itemCode] = level; next[sid] = row; });
      return next;
    });
  };
  const setNote = (sid, code, text) => { setSaved(""); setNotes((prev) => ({ ...prev, [sid]: { ...(prev[sid] || {}), [code]: text.slice(0, 400) } })); };

  const save = async () => {
    if (!changes.length) return;
    setSaving(true); setError(""); setSaved("");
    try {
      await API.put("/competencies", { className, year: Number(year), term, changes });
      setSaved(`${changes.length} change${changes.length === 1 ? "" : "s"} saved.`);
      await load();
      setSaved(`${changes.length} change${changes.length === 1 ? "" : "s"} saved.`);
    } catch (e) {
      setError(e.response?.data?.message || "Could not save the ratings.");
    } finally { setSaving(false); }
  };

  const item = ITEMS.find((i) => i.code === itemCode) || ITEMS[0];
  const ratedForItem = students.filter((s) => ratings[String(s.id)]?.[itemCode]).length;

  return (
    <Screen>
      <style>{CSS}</style>
      <PageHeader
        title="Core competencies and values"
        desc={`Rate each ${T.learner.toLowerCase()} every ${String(T.period || "term").toLowerCase()} on the seven core competencies and eight national values (KICD). The ratings print on the report card.`}
        Icon={Award}
      />

      {!profile.competencies && (
        <div className="dc-alert" role="note"><AlertTriangle size={16} /><span>This institution is not set up as a CBE school, so these ratings will not print on its report cards. Finance sets the institution type.</span></div>
      )}
      {error && <div className="dc-alert" role="alert"><AlertTriangle size={16} /><span>{error}</span></div>}

      <Panel>
        {classes === null ? <Skeleton h={40} /> : classes.length === 0 ? (
          <EmptyState Icon={Users} title="No classes to rate" hint={office ? "There are no classes with learners yet."
            : raters === "office_only" ? "This school has the office rate competencies and values."
              : raters === "class_and_subject_teachers" ? "You can rate the classes you teach or are class teacher of. Ask the office to assign you to a class."
                : "Only the class teacher can rate a class. Ask the office to add you as the class teacher under School Settings, Class Teachers."} />
        ) : (
          <div className="cr-pick">
            <label className="dc-field" htmlFor="cr-class">
              <span className="dc-field-label">{T.className}</span>
              <select id="cr-class" className="dc-select" value={className} onChange={(e) => setClassName(e.target.value)}>
                {classes.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label className="dc-field cr-narrow" htmlFor="cr-year">
              <span className="dc-field-label">Year</span>
              <input id="cr-year" className="dc-input" type="number" min="2000" max="2100" value={year} onChange={(e) => setYear(e.target.value)} />
            </label>
            <label className="dc-field cr-narrow" htmlFor="cr-term">
              <span className="dc-field-label">{T.period || "Term"}</span>
              <select id="cr-term" className="dc-select" value={term} onChange={(e) => setTerm(e.target.value)}>
                {terms.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
            </label>
          </div>
        )}
      </Panel>

      {classes && classes.length > 0 && (
        <Panel>
          <Tabs value={view} onChange={setView} tabs={[{ key: "rate", label: "Rate by item" }, { key: "overview", label: "Overview" }, { key: "notes", label: "Notes" }]} />
          <div style={{ height: 14 }} />

          {loading ? (
            <div aria-hidden="true">{[0, 1, 2, 3].map((i) => <Skeleton key={i} h={34} style={{ marginBottom: 8 }} />)}</div>
          ) : !students.length ? (
            <EmptyState Icon={Users} title={`No ${T.learners.toLowerCase()} in this ${T.className.toLowerCase()}`} hint="Learners appear here once they are registered in the class." />
          ) : view === "rate" ? (
            <>
              <div className="cr-items">
                {groups.map((g) => (
                  <div key={g} className="cr-items-group" role="group" aria-label={g}>
                    <span className="cr-items-label">{g}</span>
                    {ITEMS.filter((i) => i.group === g).map((i) => {
                      const n = students.filter((s) => ratings[String(s.id)]?.[i.code]).length;
                      return (
                        <button key={i.code} type="button" className={`cr-chip${i.code === itemCode ? " is-on" : ""}`} aria-pressed={i.code === itemCode} onClick={() => setItemCode(i.code)}>
                          {i.label}<small>{n}/{students.length}</small>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
              <div className="cr-bar" style={{ marginTop: 16 }}>
                <div className="cr-bar-left">
                  <strong style={{ color: "var(--text)" }}>{item.label}</strong>
                  <span>{ratedForItem} of {students.length} rated</span>
                </div>
                <div className="cr-bar-left">
                  <span>Fill the empty ones with</span>
                  <span className="cr-levels">
                    {LEVELS.map((l) => <button key={l.code} type="button" className="cr-lv" title={l.label} onClick={() => fillEmpty(l.code)}>{l.code}</button>)}
                  </span>
                </div>
              </div>
              <div className="cr-tablewrap" style={{ marginTop: 10 }}>
                <table className="dc-table" data-no-export aria-label={`${item.label} ratings`}>
                  <thead><tr><th>{T.learner}</th><th>Admission no</th><th>Level</th></tr></thead>
                  <tbody>
                    {students.map((s) => {
                      const sid = String(s.id);
                      const cur = ratings[sid]?.[itemCode] || "";
                      return (
                        <tr key={sid}>
                          <td>{s.name}</td>
                          <td className="cr-mute">{s.admissionNo || "—"}</td>
                          <td>
                            <span className="cr-levels" role="radiogroup" aria-label={`${item.label} for ${s.name}`}>
                              {LEVELS.map((l) => (
                                <button key={l.code} type="button" role="radio" aria-checked={cur === l.code} className="cr-lv" data-on={cur === l.code ? l.code : undefined} title={l.label} onClick={() => setLevel(sid, itemCode, l.code)}>{l.code}</button>
                              ))}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </>
          ) : view === "overview" ? (
            <div className="cr-tablewrap">
              <table className="dc-table" aria-label={`Competency and values ratings, ${className}, ${term} ${year}`}>
                <thead>
                  <tr>
                    <th>{T.learner}</th>
                    {ITEMS.map((i) => <th key={i.code} title={i.label}>{abbr(i.label)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s) => (
                    <tr key={s.id}>
                      <td>{s.name}</td>
                      {ITEMS.map((i) => {
                        const l = ratings[String(s.id)]?.[i.code];
                        return <td key={i.code}><span className="cr-tag" data-l={l || undefined}>{l || "—"}</span></td>;
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="cr-legend">{ITEMS.map((i) => `${abbr(i.label)} ${i.label}`).join(" · ")}. {LEVELS.map((l) => `${l.code} ${l.label}`).join(", ")}.</p>
            </div>
          ) : (
            <div className="cr-tablewrap">
              <table className="dc-table" data-no-export aria-label="Co-curricular activities and remarks">
                <thead><tr><th>{T.learner}</th><th>Co-curricular activities</th><th>Class {T.teacher.toLowerCase()}'s remark</th>{pciNote && <th>Pertinent and contemporary issues</th>}</tr></thead>
                <tbody>
                  {students.map((s) => {
                    const sid = String(s.id);
                    return (
                      <tr key={sid}>
                        <td>{s.name}</td>
                        <td className="cr-note"><input className="dc-input" aria-label={`Co-curricular activities for ${s.name}`} placeholder="Clubs, sports, games, societies" value={notes[sid]?.co_curricular || ""} onChange={(e) => setNote(sid, "co_curricular", e.target.value)} /></td>
                        <td className="cr-note"><input className="dc-input" aria-label={`Remark for ${s.name}`} placeholder="Short remark for the report card" value={notes[sid]?.teacher_remark || ""} onChange={(e) => setNote(sid, "teacher_remark", e.target.value)} /></td>
                        {pciNote && <td className="cr-note"><input className="dc-input" aria-label={`Pertinent and contemporary issues for ${s.name}`} placeholder="e.g. Environmental education: tree planting" value={notes[sid]?.pci_note || ""} onChange={(e) => setNote(sid, "pci_note", e.target.value)} /></td>}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {students.length > 0 && (
            <div className="cr-bar" style={{ marginTop: 16 }}>
              <div className="cr-bar-left">
                {saved ? <span className="cr-ok" role="status"><CheckCircle2 size={15} />{saved}</span>
                  : <span>{changes.length ? `${changes.length} unsaved change${changes.length === 1 ? "" : "s"}` : "No unsaved changes"}</span>}
              </div>
              <div className="cr-bar-left">
                <Button variant="ghost" Icon={RotateCcw} disabled={!changes.length || saving} onClick={() => { setRatings(JSON.parse(JSON.stringify(data.ratings || {}))); setNotes(JSON.parse(JSON.stringify(data.notes || {}))); }}>Undo changes</Button>
                <Button variant="primary" Icon={Save} loading={saving} disabled={!changes.length || saving} onClick={save}>Save changes</Button>
              </div>
            </div>
          )}
        </Panel>
      )}
    </Screen>
  );
}
