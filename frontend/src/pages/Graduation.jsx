import React, { useCallback, useEffect, useMemo, useState } from "react";
import API from "../api";
import { downloadServerPdf } from "../utils/serverPdf";
import useSchoolSettings from "../hooks/useSchoolSettings";
import { GraduationCap, Printer, Search, Users, CheckSquare, Layers, ChevronLeft, ChevronRight, AlertTriangle, CalendarCheck } from "lucide-react";
import {
  Screen, PageHeader, MetricStrip, Panel, Button, EmptyState, Skeleton, ProgressBar, Toast, Tabs, ConfirmProvider, useConfirm,
} from "../components/dashboard/DashboardKit";
import CeremonyWorkspace from "../components/graduation/CeremonyWorkspace";

const PAGE_SIZE = 20;
const idOf = (g) => g.id ?? g._id;

/* Students → Graduation
     Ceremonies  prospective graduates, requirements, clearance, gowns, tentative and final lists
     Graduates   graduate records and completion letters (unchanged) */
export default function Graduation() {
  return <ConfirmProvider><GraduationInner /></ConfirmProvider>;
}

function GraduationInner() {
  const { settings: school } = useSchoolSettings();
  const askConfirm = useConfirm();
  const [view, setView] = useState("ceremonies");

  const [graduated, setGraduated] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [search, setSearch] = useState("");
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [page, setPage] = useState(1);
  const [classFilter, setClassFilter] = useState([]);
  const [yearFilter, setYearFilter] = useState([]);
  const [toast, setToast] = useState(null);

  const notify = useCallback((msg, type = "success") => {
    setToast({ msg, type, id: Date.now() });
    setTimeout(() => setToast(null), 3200);
  }, []);

  const fetchGraduated = async () => {
    try {
      setLoading(true);
      const res = await API.get("/graduations");
      setGraduated(Array.isArray(res.data) ? res.data : res.data?.data || []);
      setError(false);
    } catch (err) {
      console.log(err);
      setError(true);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchGraduated(); }, []);

  const allClasses = useMemo(() => [...new Set(graduated.map((g) => g.studentClass).filter(Boolean))].sort(), [graduated]);
  const allYears = useMemo(() => [...new Set(graduated.map((g) => g.graduationYear).filter(Boolean))].sort().reverse(), [graduated]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase();
    return graduated
      .filter((g) => (g.name || "").toLowerCase().includes(q) || String(g.admissionNo || "").toLowerCase().includes(q))
      .filter((g) => (classFilter.length ? classFilter.includes(g.studentClass) : true))
      .filter((g) => (yearFilter.length ? yearFilter.includes(g.graduationYear) : true));
  }, [graduated, search, classFilter, yearFilter]);

  useEffect(() => { setPage(1); }, [search, classFilter, yearFilter]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = useMemo(() => filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE), [filtered, page]);

  const byYear = useMemo(() => {
    const map = {};
    graduated.forEach((g) => { const y = g.graduationYear || "Unknown"; map[y] = (map[y] || 0) + 1; });
    return Object.keys(map).sort().reverse().map((k) => ({ year: k, count: map[k] }));
  }, [graduated]);
  const maxYear = Math.max(1, ...byYear.map((y) => y.count));

  const selected = graduated.filter((g) => selectedIds.has(String(idOf(g))));
  const allFilteredSelected = filtered.length > 0 && filtered.every((g) => selectedIds.has(String(idOf(g))));

  const toggle = (g) => {
    const id = String(idOf(g));
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  };

  const toggleAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) filtered.forEach((g) => next.delete(String(idOf(g))));
      else filtered.forEach((g) => next.add(String(idOf(g))));
      return next;
    });
  };

  const toggleChip = (setter) => (value) =>
    setter((p) => (p.includes(value) ? p.filter((x) => x !== value) : [...p, value]));

  /* Update 19: completion certificates are drawn by the server from the graduate records, in the
     house style, one page per graduate with its own seal, QR code and registered CT- code. */
  const [printing, setPrinting] = useState(false);
  const printLetters = async (list) => {
    if (!list.length) { notify("Select at least one graduate", "error"); return; }
    if (list.length > 400) { notify("At most 400 certificates at a time. Filter by class or year and print in parts.", "error"); return; }
    setPrinting(true);
    const r = await downloadServerPdf("/graduation/completion-certificates.pdf", { ids: list.map(idOf) }, `Completion-certificates-${list.length}.pdf`);
    setPrinting(false);
    if (r.ok) notify(list.length === 1 ? "Certificate downloaded." : `${list.length} certificates downloaded.`);
    else notify(r.message || "The certificates could not be created.", "error");
  };

  return (
    <Screen>
      <Toast toast={toast} />
      <PageHeader
        title="Graduation"
        Icon={GraduationCap}
        desc="Prospective graduates, requirements, clearance and gowns, the tentative and final lists, graduate records and completion certificates."
        actions={view === "graduates" ? (
          <Button variant="primary" Icon={Printer} onClick={() => printLetters(selected)} loading={printing} disabled={!selected.length}>
            Certificates{selected.length ? ` (${selected.length})` : ""}
          </Button>
        ) : null}
      />

      <Tabs value={view} onChange={setView} tabs={[
        { key: "ceremonies", label: "Ceremonies", Icon: CalendarCheck },
        { key: "graduates", label: "Graduates", Icon: GraduationCap, count: graduated.length || undefined },
      ]} />
      <div style={{ height: 16 }} />

      {view === "ceremonies" && (
        <CeremonyWorkspace notify={notify} askConfirm={askConfirm} school={school} onCompleted={fetchGraduated} />
      )}

      {view === "graduates" && (<>

      {error && (
        <div className="dc-alert" role="alert">
          <AlertTriangle size={16} />
          <span style={{ flex: 1 }}>Couldn't load graduation records.</span>
          <Button size="sm" onClick={fetchGraduated}>Retry</Button>
        </div>
      )}

      <MetricStrip
        delay={1}
        loading={loading}
        items={[
          { label: "Graduates", value: graduated.length, Icon: GraduationCap, foot: "All-time" },
          { label: "Classes", value: allClasses.length, Icon: Layers, foot: `${allYears.length} graduation year${allYears.length === 1 ? "" : "s"}` },
          { label: "Showing", value: filtered.length, Icon: Users, foot: classFilter.length || yearFilter.length || search ? "Filtered" : "No filters" },
          { label: "Selected", value: selected.length, Icon: CheckSquare, foot: selected.length ? "Ready to print" : "None" },
        ]}
      />

      <div className="dc-grid dc-grid-main">
        <Panel title="Graduates" delay={2}
          actions={
            <div className="dc-input-wrap" style={{ width: 240 }}>
              <Search size={15} />
              <input className="dc-input" placeholder="Name or admission no." value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          }
        >
          {(allClasses.length > 0 || allYears.length > 0) && (
            <div style={{ display: "grid", gap: 10, marginBottom: 16 }}>
              <ChipRow label="Class" options={allClasses} value={classFilter} onToggle={toggleChip(setClassFilter)} onClear={() => setClassFilter([])} />
              <ChipRow label="Year" options={allYears} value={yearFilter} onToggle={toggleChip(setYearFilter)} onClear={() => setYearFilter([])} />
            </div>
          )}

          {loading ? (
            <div style={{ display: "grid", gap: 12 }}>
              {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} h={22} />)}
            </div>
          ) : filtered.length === 0 ? (
            <EmptyState Icon={GraduationCap} title={graduated.length ? "No graduates match these filters" : "No graduates yet"} />
          ) : (
            <>
              <div className="dc-table-wrap" style={{ maxHeight: 620 }}>
                <table className="dc-table" aria-label="Graduates">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>
                        <input type="checkbox" checked={allFilteredSelected} onChange={toggleAllFiltered} aria-label="Select all graduates in this view" />
                      </th>
                      <th>Name</th>
                      <th>Admission no.</th>
                      <th>Class</th>
                      <th>Year</th>
                      <th style={{ width: 1 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {paginated.map((g) => {
                      const on = selectedIds.has(String(idOf(g)));
                      return (
                        <tr key={idOf(g)} className={`is-clickable${on ? " is-checked" : ""}`} onClick={() => toggle(g)}>
                          <td onClick={(e) => e.stopPropagation()}>
                            <input type="checkbox" checked={on} onChange={() => toggle(g)} aria-label={`Select ${g.name}`} />
                          </td>
                          <td style={{ fontWeight: 500 }}>{g.name}</td>
                          <td className="dc-num dc-muted">{g.admissionNo || "—"}</td>
                          <td>{g.studentClass || "—"}</td>
                          <td className="dc-num">{g.graduationYear || "—"}</td>
                          <td onClick={(e) => e.stopPropagation()}>
                            <Button size="sm" variant="ghost" Icon={Printer} onClick={() => printLetters([g])} disabled={printing}>Certificate</Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 14, gap: 12, flexWrap: "wrap" }}>
                <span className="dc-muted dc-num" style={{ fontSize: 13 }}>
                  {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, filtered.length)} of {filtered.length}
                </span>
                <div style={{ display: "flex", gap: 6 }}>
                  <Button size="sm" Icon={ChevronLeft} onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Previous</Button>
                  <Button size="sm" onClick={() => setPage((p) => Math.min(pageCount, p + 1))} disabled={page === pageCount}>
                    Next <ChevronRight size={14} />
                  </Button>
                </div>
              </div>
            </>
          )}
        </Panel>

        <Panel title="Graduates by year" delay={3}>
          {loading ? (
            <div style={{ display: "grid", gap: 16 }}>
              {Array.from({ length: 4 }).map((_, i) => <div key={i}><Skeleton w="30%" h={12} /><Skeleton h={6} style={{ marginTop: 8 }} /></div>)}
            </div>
          ) : byYear.length === 0 ? (
            <EmptyState title="No data yet" />
          ) : (
            <table className="dc-table dc-role-table" aria-label="Graduates by year">
              <thead><tr><th>Year</th><th style={{ textAlign: "right" }}>Graduates</th></tr></thead>
              <tbody>
                {byYear.map((y, i) => (
                  <tr key={y.year}>
                    <td style={{ width: "100%" }}>
                      <div className="dc-num" style={{ fontWeight: 500, marginBottom: 7 }}>{y.year}</div>
                      <ProgressBar value={y.count} max={maxYear} tone={i === 0 ? undefined : "muted"} delay={i} height={5} />
                    </td>
                    <td className="dc-num" style={{ textAlign: "right" }}>{y.count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
      </div>
      </>)}
    </Screen>
  );
}

function ChipRow({ label, options, value, onToggle, onClear }) {
  if (!options.length) return null;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
      <span className="dc-field-label" style={{ width: 44 }}>{label}</span>
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            className={`dc-btn dc-btn-sm ${on ? "dc-btn-primary" : "dc-btn-secondary"}`}
            aria-pressed={on}
            onClick={() => onToggle(o)}
          >
            {o}
          </button>
        );
      })}
      {value.length > 0 && <Button size="sm" variant="ghost" onClick={onClear}>Clear</Button>}
    </div>
  );
}
