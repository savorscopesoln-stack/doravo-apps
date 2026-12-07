import React, { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api";
import { Trophy, ChevronRight, Inbox, BarChart3, Award, FileCheck2 } from "lucide-react";
import { round2, fmt2 } from "../../utils/format";
import { Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

const gradeFor = (pct) => {
  if (pct === null) return { label: "—", tone: undefined };
  if (pct >= 75) return { label: "Distinction", tone: "success" };
  if (pct >= 60) return { label: "Credit", tone: "info" };
  if (pct >= 40) return { label: "Pass", tone: "warning" };
  return { label: "Refer", tone: "danger" };
};

const RESULTS_CSS = `
.sr-list { display: grid; }
.sr-row { display: grid; grid-template-columns: minmax(0, 1fr) 90px 110px 20px; align-items: center; gap: 16px; width: 100%; padding: 14px 6px;
  background: transparent; border: 0; border-bottom: 1px solid var(--border); text-align: left; font: inherit; color: inherit; cursor: pointer; transition: background .15s ease; }
.sr-row:last-child { border-bottom: 0; }
.sr-row:hover { background: var(--hover); }
.sr-row.sr-static { cursor: default; }
.sr-row.sr-static:hover { background: transparent; }
.sr-note { font-size: 11.5px; color: var(--text-muted); }
.sr-title { font-size: 14px; font-weight: 500; color: var(--text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sr-sub { font-size: 12.5px; color: var(--text-muted); margin-top: 2px; }
.sr-score { font-size: 14px; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; }
.sr-score small { display: block; font-size: 11.5px; font-weight: 400; color: var(--text-muted); }
@media (max-width: 640px) { .sr-row { grid-template-columns: minmax(0, 1fr) auto 16px; } .sr-row .dc-badge { display: none; } }
`;

/* Landing page behind the "Results Summary" sidebar link. Lists every
   e-assessment and main-exam paper this student has been marked and released
   on. Online papers link to the per-question breakdown (StudentMarkedPaper);
   paper-and-pen papers (paper: true) were marked by hand, so they show the
   mark only and have no marked paper to open. */
export default function StudentResults() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [results, setResults] = useState([]);

  useEffect(() => {
    load();
  }, []);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get("/e-assessments", { params: { include_paper: 1 } });
      const data = res.data?.assessments || res.data?.data || res.data || [];
      const released = data.filter((a) => String(a.my_submission_status || "").toLowerCase() === "released");
      setResults(released);
    } catch (err) {
      setError(err?.response?.data?.message || "Your results could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const rows = useMemo(
    () =>
      results.map((r) => {
        const total = Number(r.total_marks) || 0;
        const score = Number(r.my_score) || 0;
        const pct = total ? round2((score / total) * 100) : null;
        return { ...r, total, score, pct, grade: gradeFor(pct) };
      }),
    [results]
  );

  const scored = rows.filter((r) => r.pct !== null);
  const average = scored.length ? round2(scored.reduce((s, r) => s + r.pct, 0) / scored.length) : null;
  const best = scored.length ? scored.reduce((a, b) => (b.pct > a.pct ? b : a)) : null;

  return (
    <Screen>
      <style>{RESULTS_CSS}</style>
      <PageHeader
        title="Results summary"
        desc="Every e-assessment and main examination paper you have been marked and released on."
        Icon={Trophy}
      />

      {error ? (
        <Panel>
          <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
            <span>{error}</span>
            <Button size="sm" onClick={load}>Retry</Button>
          </div>
        </Panel>
      ) : (
        <>
          <MetricStrip
            loading={loading}
            items={[
              { label: "Released results", value: rows.length, Icon: FileCheck2, foot: "Marked and released" },
              { label: "Average", value: average !== null ? fmt2(average) : "—", suffix: average !== null ? "%" : "", Icon: BarChart3, foot: average !== null ? gradeFor(average).label : "No scores yet" },
              { label: "Best result", value: best ? fmt2(best.pct) : "—", suffix: best ? "%" : "", Icon: Award, foot: best?.title || "—" },
            ]}
          />
          <div style={{ height: 20 }} />

          <Panel title="Assessments" Icon={FileCheck2} desc="Open an online paper to see your marks question by question. Papers written on paper show the mark only.">
            {loading ? (
              <p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading your results…</p>
            ) : rows.length === 0 ? (
              <EmptyState Icon={Inbox} title="No released results yet" hint="When your marks for an e-assessment or a main examination paper are released, they appear here." />
            ) : (
              <div className="sr-list">
                {rows.map((r) => {
                  const body = (
                    <>
                      <span style={{ minWidth: 0 }}>
                        <span className="sr-title" style={{ display: "block" }}>{r.title}</span>
                        <span className="sr-sub">
                          {r.paper
                            ? [r.subject, r.main_exam_name ? `Main exam: ${r.main_exam_name}` : "Main exam", "Written on paper"].filter(Boolean).join(" · ")
                            : [r.subject || "—", r.main_exam_name ? `Main exam: ${r.main_exam_name}` : (r.teacher_name || "Teacher")].join(" · ")}
                        </span>
                      </span>
                      <span className="sr-score">
                        {r.pct !== null ? `${fmt2(r.pct)}%` : "—"}
                        {r.total > 0 && <small>{fmt2(r.score)} / {r.total}</small>}
                      </span>
                      <span style={{ justifySelf: "end" }}><Badge tone={r.grade.tone}>{r.grade.label}</Badge></span>
                      {r.paper ? <span aria-hidden="true" /> : <ChevronRight size={16} color="var(--text-muted)" />}
                    </>
                  );
                  // Paper and pen: marked by hand, so there is no marked paper to open.
                  return r.paper ? (
                    <div key={r.id} className="sr-row sr-static" title="Written on paper and marked by hand: there is no marked paper to open.">{body}</div>
                  ) : (
                    <button key={r.id} type="button" className="sr-row" onClick={() => navigate(`/student/e-assessments/${r.id}/result`)}>{body}</button>
                  );
                })}
              </div>
            )}
          </Panel>
        </>
      )}
    </Screen>
  );
}
