import React, { useCallback, useEffect, useMemo, useState } from "react";
import API from "../../api";
import { downloadTablesPdf } from "../../utils/pdfExport";
import { useConfirm } from "../dashboard/DashboardKit";
import { Folder, FolderOpen, FolderArchive, ChevronRight, RotateCcw, Download, Search, PenLine, MonitorSmartphone } from "lucide-react";

/* Exam folders on the E-Assessments "Past Exams" tab.
     Paper and pen ▸ <exam> ▸ its paper-and-pen papers (created by themselves with the exam)
                          ▸ Online papers ▸ papers of that exam that use an online assessment
     Online exams  ▸ <exam> ▸ its papers
     Past Exams    ▸ <exam> ▸ papers ▸ submissions   (finished, fully released, filed away)
   Filing an exam away only changes its status (nothing is deleted): its papers and submissions leave
   the active tabs, released marks stay in the Marks table, and the exam can be restored at any time. */

const css = {
  card: { background: "var(--card, #fff)", border: "1px solid var(--border, #E2E5EA)", borderRadius: 12 },
  muted: { color: "var(--text-muted, #64748B)", fontSize: 12 },
  h: { margin: "0 0 10px", fontSize: 15, fontWeight: 700, color: "var(--text, #0B0F19)" },
  btn: { display: "inline-flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 8, border: "1px solid var(--border, #E2E5EA)", background: "var(--card, #fff)", color: "var(--text, #0B0F19)", fontSize: 12.5, fontWeight: 600, cursor: "pointer" },
  th: { textAlign: "left", fontSize: 11, textTransform: "uppercase", letterSpacing: ".04em", color: "var(--text-muted, #64748B)", padding: "8px 10px", whiteSpace: "nowrap" },
  td: { padding: "8px 10px", fontSize: 13, color: "var(--text, #0B0F19)", borderTop: "1px solid var(--border, #E2E5EA)" },
  chip: { display: "inline-flex", alignItems: "center", gap: 4, padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 600, background: "var(--hover, #F1F3F6)", color: "var(--text-secondary, #475569)", border: "1px solid var(--border, #E2E5EA)", whiteSpace: "nowrap" },
};
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" }) : "—");
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" }) : "—");
const isPaper = (e) => e.delivery_mode === "paper";
const paperLabel = (p) => `${p.subject || p.title}${p.paper_label ? ` · ${p.paper_label}` : ""}`;

function DeliveryChip({ exam }) {
  return isPaper(exam)
    ? <span style={css.chip}><PenLine size={11} /> Paper and pen</span>
    : <span style={css.chip}><MonitorSmartphone size={11} /> Online</span>;
}

/* A collapsible folder row. */
function FolderRow({ title, sub, open, onToggle, right, children, level = 0, Icon }) {
  return (
    <div style={{ ...css.card, marginBottom: 10, overflow: "hidden", ...(level ? { background: "var(--bg, #F8F9FB)" } : null) }}>
      <div onClick={onToggle} role="button" tabIndex={0} aria-expanded={open} onKeyDown={(e) => e.key === "Enter" && onToggle()}
        style={{ display: "flex", alignItems: "center", gap: 10, padding: "12px 14px", cursor: "pointer" }}>
        <ChevronRight size={16} style={{ transform: open ? "rotate(90deg)" : "none", transition: "transform .15s", flexShrink: 0 }} />
        {Icon ? <Icon size={18} style={{ flexShrink: 0 }} /> : open ? <FolderOpen size={18} style={{ flexShrink: 0 }} /> : <Folder size={18} style={{ flexShrink: 0 }} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, color: "var(--text, #0B0F19)" }}>{title}</div>
          {sub && <div style={css.muted}>{sub}</div>}
        </div>
        <div onClick={(e) => e.stopPropagation()} style={{ display: "flex", gap: 8, alignItems: "center" }}>{right}</div>
      </div>
      {open && <div style={{ padding: "0 14px 14px", borderTop: "1px solid var(--border, #E2E5EA)" }}>{children}</div>}
    </div>
  );
}

const examSub = (e) => [
  [e.academic_year, e.term].filter(Boolean).join(" · ") || null,
  `${e.paper_count} paper(s)`,
  `${e.submission_count} ${isPaper(e) ? "mark(s)" : "submission(s)"}`,
  !e.archived && e.blocked_reason ? `Not ready for Past Exams: ${e.blocked_reason}` : null,
].filter(Boolean).join(" · ");

/* Papers of one exam as a table. */
function PapersTable({ papers, subs, paper }) {
  const count = (id, st) => subs.filter((s) => s.e_assessment_id === id && (!st || s.status === st)).length;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ width: "100%", borderCollapse: "collapse" }} aria-label={paper ? "Paper-and-pen papers" : "Papers"}>
        <thead><tr>{(paper
          ? ["Paper", "Class", "Written", "Out of", "Last day for marks", "Marks entered", "Released"]
          : ["Paper", "Class", "Date", "Out of", "Assessment", "Submissions", "Released"]).map((h) => <th key={h} style={css.th}>{h}</th>)}</tr></thead>
        <tbody>
          {papers.map((p) => (
            <tr key={`${p.id}-${p.session_id}`}>
              <td style={{ ...css.td, fontWeight: 600 }}>{paperLabel(p)}</td>
              <td style={css.td}>{p.class_name || "Whole cohort"}</td>
              <td style={css.td}>{fmtDay(p.start_time || p.exam_date)}</td>
              <td style={css.td}>{p.total_marks || 100}</td>
              <td style={css.td}>{paper ? fmtDay(p.marks_due) : <span style={{ textTransform: "capitalize" }}>{p.assessment_status || "—"}</span>}</td>
              <td style={css.td}>{count(p.id)}</td>
              <td style={css.td}>{count(p.id, "released")}</td>
            </tr>
          ))}
          {!papers.length && <tr><td colSpan={7} style={{ ...css.td, textAlign: "center", ...css.muted }}>No papers yet</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function FolderContents({ examId }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [onlineOpen, setOnlineOpen] = useState(false);
  useEffect(() => {
    let live = true;
    API.get(`/e-assessments/admin/past-exams/${examId}`)
      .then((r) => live && setData(r.data))
      .catch((e) => live && setErr(e?.response?.data?.message || "Could not open this folder"));
    return () => { live = false; };
  }, [examId]);

  const rows = useMemo(() => {
    if (!data) return [];
    const t = q.trim().toLowerCase();
    return t ? data.submissions.filter((s) => [s.student_name, s.admissionNo].some((v) => String(v || "").toLowerCase().includes(t))) : data.submissions;
  }, [data, q]);

  if (err) return <div style={{ color: "var(--destructive, #DC2626)", fontSize: 13, paddingTop: 12 }}>{err}</div>;
  if (!data) return <div style={{ ...css.muted, paddingTop: 12 }}>Loading…</div>;

  const paperExam = isPaper(data.exam);
  const paperPapers = data.papers.filter((p) => p.delivery === "paper");
  const onlinePapers = data.papers.filter((p) => p.delivery !== "paper");
  const paperName = (id) => { const p = data.papers.find((x) => x.id === id); return p ? `${paperLabel(p)}${p.class_name ? ` (${p.class_name})` : ""}` : "—"; };
  const totalOf = (id) => data.papers.find((x) => x.id === id)?.total_marks;

  const pdf = () => downloadTablesPdf({
    title: `Exam folder — ${data.exam.name}`,
    subtitle: `${data.papers.length} paper(s) · ${data.submissions.length} mark(s)`,
    filename: `exam-folder-${data.exam.name}`.replace(/[^\w-]+/g, "-"),
    sections: data.papers.map((p) => ({
      heading: `${paperLabel(p)}${p.class_name ? ` — ${p.class_name}` : ""}${paperExam && p.delivery !== "paper" ? " (online)" : ""}`,
      head: ["Student", "Admission", `Score /${p.total_marks || 100}`, "Status", "Released"],
      body: data.submissions.filter((s) => s.e_assessment_id === p.id)
        .map((s) => [s.student_name || "", s.admissionNo || "", s.score ?? "—", s.status, fmtDate(s.released_at)]),
    })),
  });

  return (
    <div style={{ paddingTop: 12 }}>
      {paperExam ? (
        <>
          <div style={{ ...css.muted, marginBottom: 8 }}>Paper-and-pen papers are created with the exam. Teachers enter their marks under Marks entry; release them from Report card marks.</div>
          <PapersTable papers={paperPapers} subs={data.submissions} paper />
          <div style={{ marginTop: 12 }}>
            <FolderRow level={1} title={`Online papers (${onlinePapers.length})`} open={onlineOpen} onToggle={() => setOnlineOpen((v) => !v)}
              sub="Papers of this exam that use an online assessment. Add one from the exam's Subjects tab (Use online assessment).">
              <div style={{ paddingTop: 12 }}><PapersTable papers={onlinePapers} subs={data.submissions} /></div>
            </FolderRow>
          </div>
        </>
      ) : <PapersTable papers={data.papers} subs={data.submissions} />}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", margin: "14px 0 10px" }}>
        <div style={{ position: "relative", flex: "1 1 220px" }}>
          <Search size={14} style={{ position: "absolute", left: 10, top: 9, color: "var(--text-muted, #64748B)" }} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search student or admission no…" aria-label="Search student or admission number"
            style={{ width: "100%", boxSizing: "border-box", padding: "7px 10px 7px 30px", borderRadius: 8, border: "1px solid var(--border, #E2E5EA)", background: "var(--card, #fff)", color: "var(--text, #0B0F19)", fontSize: 13 }} />
        </div>
        <button type="button" style={css.btn} onClick={pdf}><Download size={13} /> PDF (per paper)</button>
      </div>
      <div style={{ overflowX: "auto", maxHeight: "50vh", overflowY: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }} aria-label={`Marks for ${data.exam.name}`}>
          <thead><tr>{["Student", "Admission", "Paper", "Score", "Status", "Released"].map((h) => <th key={h} style={css.th}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id}>
                <td style={{ ...css.td, fontWeight: 600 }}>{s.student_name || s.student_id}</td>
                <td style={css.td}>{s.admissionNo || "—"}</td>
                <td style={css.td}>{paperName(s.e_assessment_id)}</td>
                <td style={css.td}>{s.score ?? "—"}{s.score != null && totalOf(s.e_assessment_id) ? ` / ${totalOf(s.e_assessment_id)}` : ""}</td>
                <td style={css.td}>{s.status}</td>
                <td style={css.td}>{fmtDate(s.released_at)}</td>
              </tr>
            ))}
            {!rows.length && <tr><td colSpan={6} style={{ ...css.td, textAlign: "center", ...css.muted }}>{paperExam ? "No marks entered yet" : "No submissions"}</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function PastExamsPanel({ showToast, onChanged }) {
  const askConfirm = useConfirm();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(null); // exam id
  const [group, setGroup] = useState({ paper: true, online: false });
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try { setExams((await API.get("/e-assessments/admin/past-exams")).data || []); }
    catch (e) { showToast?.(e?.response?.data?.message || "Could not load the exam folders", "error"); }
    finally { setLoading(false); }
  }, [showToast]);
  useEffect(() => { load(); }, [load]);

  const act = async (exam, what) => {
    const msg = what === "archive"
      ? `Move "${exam.name}" to Past Exams?\n\nIts papers and marks leave the active tabs. Nothing is deleted, released marks stay on report cards, and you can restore it any time.`
      : `Restore "${exam.name}" to the active tabs?`;
    if (!(await askConfirm(msg))) return;
    setBusy(exam.id);
    try {
      await API.put(`/e-assessments/admin/past-exams/${exam.id}/${what}`);
      showToast?.(what === "archive" ? `"${exam.name}" moved to Past Exams` : `"${exam.name}" restored`);
      setOpen(null);
      await load();
      onChanged?.();
    } catch (e) { showToast?.(e?.response?.data?.message || "Failed", "error"); }
    finally { setBusy(null); }
  };

  const active = exams.filter((e) => !e.archived && e.status !== "cancelled");
  const paperExams = active.filter(isPaper);
  const onlineExams = active.filter((e) => !isPaper(e));
  const past = exams.filter((e) => e.archived);
  const ready = exams.filter((e) => e.can_archive);

  if (loading) return <div style={css.muted}>Loading…</div>;

  const examFolder = (e, extra) => (
    <FolderRow key={e.id} title={e.name} sub={examSub(e)} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)}
      right={<>{extra}{e.can_archive && <button type="button" style={css.btn} disabled={busy === e.id} onClick={() => act(e, "archive")}><FolderArchive size={13} /> Move to Past Exams</button>}</>}>
      {open === e.id && <FolderContents examId={e.id} />}
    </FolderRow>
  );

  return (
    <div>
      <section style={{ marginBottom: 24 }}>
        <h3 style={css.h}>Exam folders</h3>
        <FolderRow title={`Paper and pen (${paperExams.length})`} sub="Main exams written on paper. Each paper's record is created with the exam; papers that use an online assessment sit in the exam's Online papers subfolder."
          Icon={PenLine} open={group.paper} onToggle={() => setGroup((g) => ({ ...g, paper: !g.paper }))}>
          <div style={{ paddingTop: 12 }}>
            {paperExams.length ? paperExams.map((e) => examFolder(e, Number(e.online_paper_count) > 0 && <span style={css.chip}>{e.online_paper_count} online</span>))
              : <div style={{ ...css.muted, padding: "8px 0" }}>No paper-and-pen exams. Create one under Examinations, Main examinations (How students write it: Paper and pen).</div>}
          </div>
        </FolderRow>
        <FolderRow title={`Online exams (${onlineExams.length})`} sub="Main exams written online. Each paper is an online assessment."
          Icon={MonitorSmartphone} open={group.online} onToggle={() => setGroup((g) => ({ ...g, online: !g.online }))}>
          <div style={{ paddingTop: 12 }}>
            {onlineExams.length ? onlineExams.map((e) => examFolder(e))
              : <div style={{ ...css.muted, padding: "8px 0" }}>No online main exams.</div>}
          </div>
        </FolderRow>
      </section>

      {ready.length > 0 && (
        <section style={{ marginBottom: 24 }}>
          <h3 style={css.h}>Ready to move to Past Exams</h3>
          <div style={{ ...css.muted, marginBottom: 8 }}>Finished, and every mark is released.</div>
          {ready.map((e) => (
            <div key={e.id} style={{ ...css.card, display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", marginBottom: 8 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, color: "var(--text, #0B0F19)" }}>{e.name}</div>
                <div style={css.muted}>{e.paper_count} paper(s) · {e.released_count}/{e.submission_count} released</div>
              </div>
              <DeliveryChip exam={e} />
              <button type="button" style={css.btn} disabled={busy === e.id} onClick={() => act(e, "archive")}>
                <FolderArchive size={14} /> Move to Past Exams
              </button>
            </div>
          ))}
        </section>
      )}

      <section style={{ marginBottom: 24 }}>
        <h3 style={css.h}><FolderArchive size={15} style={{ verticalAlign: -2 }} /> Past Exams ({past.length})</h3>
        {past.length === 0
          ? <div style={{ ...css.card, padding: 24, textAlign: "center", ...css.muted }}>No past exams yet. Once an exam is finished and all its marks are released it can be filed here.</div>
          : past.map((e) => (
            <FolderRow key={e.id} title={e.name} sub={examSub(e)} open={open === e.id} onToggle={() => setOpen(open === e.id ? null : e.id)}
              right={<><DeliveryChip exam={e} /><button type="button" style={css.btn} disabled={busy === e.id} onClick={() => act(e, "restore")}><RotateCcw size={13} /> Restore</button></>}>
              {open === e.id && <FolderContents examId={e.id} />}
            </FolderRow>
          ))}
      </section>
    </div>
  );
}
