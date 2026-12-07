import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import API, { resolveFileUrl } from "../../api";
import {
  FileQuestion, MessageSquareText, Check, X, ListChecks, FileCheck2, Hourglass,
} from "lucide-react";
import { round2, fmt2 } from "../../utils/format";
import { sanitizeHtml, answerToSafeHtml } from "../../utils/safeHtml";
import { applyAutoWrong, isBlankAnswerHtml, blankXHtml } from "../../utils/markingSync";
import { hasDrawing, withMusicOverlays } from "../../utils/musicAnswer";
import { Screen, PageHeader, Panel, MetricStrip, Badge, Button, EmptyState } from "../../components/dashboard/DashboardKit";

/* Styles for the marked answer and the point-by-point marking. The
   .hl-* classes come from the saved marking HTML and markingSync helpers. */
const MP_CSS = `
.mp-q { background: var(--card); border: 1px solid var(--border); border-radius: var(--radius); padding: 18px 20px; min-width: 0; }
.mp-q + .mp-q { margin-top: 14px; }
.mp-q-head { display: flex; gap: 14px; align-items: flex-start; }
.mp-q-num { flex: none; min-width: 34px; height: 26px; padding: 0 8px; border-radius: 6px; background: var(--hover); border: 1px solid var(--border); display: grid; place-items: center; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); font-variant-numeric: tabular-nums; }
.mp-q-text { flex: 1; min-width: 0; font-size: 14.5px; line-height: 1.55; color: var(--text); font-weight: 500; white-space: pre-wrap; }
.mp-q-imgs { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 10px; }
.mp-q-imgs img { max-width: min(100%, 360px); max-height: 260px; border-radius: var(--radius-sm); border: 1px solid var(--border); object-fit: contain; background: #fff; }
.mp-q-mark { flex: none; display: inline-flex; align-items: center; gap: 8px; }
.mp-q-score { font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; color: var(--text); white-space: nowrap; }
.mp-dot { width: 22px; height: 22px; border-radius: 50%; display: grid; place-items: center; color: #fff; flex: none; }
.mp-dot[data-ok="true"] { background: var(--success); }
.mp-dot[data-ok="false"] { background: var(--destructive); }
.mp-dot-sm { width: 18px; height: 18px; }
.mp-opts { display: grid; gap: 8px; margin-top: 14px; }
.mp-opt { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border: 1px solid var(--border); border-radius: var(--radius-sm); font-size: 13.5px; color: var(--text); }
.mp-opt[data-state="correct"] { border-color: color-mix(in srgb, var(--success) 45%, transparent); background: var(--success-tint); }
.mp-opt[data-state="wrong"] { border-color: color-mix(in srgb, var(--destructive) 45%, transparent); background: var(--destructive-tint); }
.mp-opt-label { flex: none; width: 24px; height: 24px; border-radius: 6px; border: 1px solid var(--border); background: var(--card); display: grid; place-items: center; font-size: 12px; font-weight: 600; }
.mp-label { font-size: 12.5px; font-weight: 500; color: var(--text-muted); margin: 16px 0 8px; }
.mp-answer { overflow-x: auto; word-break: break-word; font-size: 14px; line-height: 1.6; color: var(--text); border: 1px solid var(--border); border-radius: var(--radius-sm); padding: 12px 14px; background: var(--card); }
.mp-answer p, .mp-answer div { margin: 0 0 6px; }
.mp-answer ul, .mp-answer ol { padding-left: 22px; margin: 0 0 8px; }
.mp-answer sub { vertical-align: sub; font-size: .75em; }
.mp-answer sup { vertical-align: super; font-size: .75em; }
.mp-answer table { border-collapse: collapse; margin: 8px 0; max-width: 100%; }
.mp-answer th, .mp-answer td { border: 1px solid var(--border); padding: 6px 10px; vertical-align: top; min-width: 48px; }
.mp-answer th { background: var(--hover); font-weight: 600; }
.mp-answer-plain { border: 0; padding: 0; background: transparent; }
.mp-answer mark.hl-mark { color: inherit; border-radius: 3px; padding: 1px 3px; cursor: default; animation: none; }
.mp-answer mark.hl-mark[data-status="correct"] { background: var(--success-tint); text-decoration: underline; text-decoration-color: var(--success); text-decoration-thickness: 2px; text-underline-offset: 3px; }
.mp-answer mark.hl-mark[data-status="wrong"] { background: var(--destructive-tint); text-decoration: underline; text-decoration-color: var(--destructive); text-decoration-thickness: 2px; text-underline-offset: 3px; }
.hl-blank-x { display: flex; flex-direction: column; align-items: center; justify-content: center; min-height: 140px; color: var(--destructive); font-size: 96px; font-weight: 700; line-height: 1; user-select: none; }
.hl-blank-x::after { content: "No answer given"; font-size: 12.5px; font-weight: 500; margin-top: 8px; color: var(--text-muted); }
.mp-answer .hl-status { display: inline-flex; align-items: center; justify-content: center; width: 15px; height: 15px; margin-left: 3px; border-radius: 50%; font-size: 9px; font-weight: 700; line-height: 1; color: #fff; vertical-align: middle; }
.mp-answer .hl-status[data-status="correct"] { background: var(--success); }
.mp-answer .hl-status[data-status="wrong"] { background: var(--destructive); width: 18px; height: 18px; font-size: 12px; }
.mp-box { margin-top: 16px; border: 1px solid var(--border); border-radius: var(--radius-sm); }
.mp-box-head { display: flex; justify-content: space-between; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 13px; font-weight: 600; color: var(--text); }
.mp-point { display: flex; gap: 10px; align-items: flex-start; padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 13.5px; }
.mp-point:last-child { border-bottom: 0; }
.mp-point-text { color: var(--text); line-height: 1.5; }
.mp-point-reason { margin-top: 3px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }
.mp-point-mark { flex: none; font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.mp-crit { padding: 12px 14px; border-bottom: 1px solid var(--border); }
.mp-crit:last-child { border-bottom: 0; }
.mp-crit-head { display: flex; justify-content: space-between; gap: 12px; font-size: 13.5px; font-weight: 600; margin-bottom: 8px; }
.mp-crit-pt { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; padding: 3px 0; }
.mp-remarks { display: flex; gap: 10px; align-items: flex-start; margin-top: 16px; padding: 12px 14px; border-radius: var(--radius-sm); background: var(--info-tint); border: 1px solid color-mix(in srgb, var(--info) 30%, transparent); font-size: 13.5px; }
.mp-remarks .mp-answer { border: 0; padding: 0; background: transparent; font-size: 13.5px; }
.mp-remarks-title { font-size: 12.5px; font-weight: 600; color: var(--info); margin-bottom: 4px; }
`;

const fmtMark = (n) => {
  const v = Number(n) || 0;
  return Number.isInteger(v) ? String(v) : String(round2(v));
};

const gradeFor = (pct) => {
  if (pct === null) return { label: "—", tone: undefined };
  if (pct >= 75) return { label: "Distinction", tone: "success" };
  if (pct >= 60) return { label: "Credit", tone: "info" };
  if (pct >= 40) return { label: "Pass", tone: "warning" };
  return { label: "Refer", tone: "danger" };
};

const Mark = ({ ok, small }) => (
  <span className={`mp-dot${small ? " mp-dot-sm" : ""}`} data-ok={ok ? "true" : "false"} aria-label={ok ? "Correct" : "Wrong"}>
    {ok ? <Check size={small ? 11 : 13} strokeWidth={3} /> : <X size={small ? 11 : 13} strokeWidth={3} />}
  </span>
);

export default function StudentMarkedPaper() {
  const { id } = useParams();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [submission, setSubmission] = useState(null);
  const [released, setReleased] = useState(false);
  const [questions, setQuestions] = useState([]);
  const [paper, setPaper] = useState(null); // paper and pen: { message } — no marked paper exists

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const load = async () => {
    try {
      setLoading(true);
      setError("");
      const res = await API.get(`/e-assessments/results/${id}`);
      setSubmission(res.data?.submission || null);
      setReleased(!!res.data?.released);
      setQuestions(res.data?.questions || []);
      setPaper(res.data?.paper ? { message: res.data.message || "" } : null);
    } catch (err) {
      setError(err?.response?.data?.message || "Your result could not be loaded.");
    } finally {
      setLoading(false);
    }
  };

  const totalMarks = Number(submission?.total_marks) || 0;
  const score = Number(submission?.score) || 0;
  const pct = totalMarks ? round2((score / totalMarks) * 100) : null;
  const grade = gradeFor(pct);

  const shell = (body, title = "Marked paper", desc) => (
    <Screen>
      <style>{MP_CSS}</style>
      <PageHeader title={title} desc={desc} Icon={FileCheck2} />
      {body}
    </Screen>
  );

  if (loading) {
    return shell(<Panel><p className="dc-muted" style={{ margin: 0, fontSize: 13.5 }}>Loading your marked paper…</p></Panel>);
  }

  if (error) {
    return shell(
      <Panel>
        <div className="dc-inline" data-tone="danger" style={{ marginTop: 0, justifyContent: "space-between", gap: 12 }} role="alert">
          <span>{error}</span>
          <Button size="sm" onClick={load}>Retry</Button>
        </div>
      </Panel>
    );
  }

  // Written on paper and marked by hand: show the released mark only, never a script.
  if (paper) {
    if (!submission) {
      return shell(
        <Panel><EmptyState Icon={Hourglass} title="Not released yet" hint="This paper was written on paper. Your mark appears on your Results summary and your report card once it is released." /></Panel>,
        "Paper and pen",
      );
    }
    return shell(
      <>
        <MetricStrip
          items={[
            { label: "Score", value: fmtMark(score), suffix: ` / ${totalMarks || "—"}`, foot: "Marks entered by your teacher", Icon: FileCheck2 },
            { label: "Percentage", value: pct !== null ? fmt2(pct) : "—", suffix: pct !== null ? "%" : undefined, foot: grade.label === "—" ? "No total set" : grade.label, Icon: ListChecks },
          ]}
        />
        <div style={{ height: 20 }} />
        <Panel><EmptyState Icon={FileQuestion} title="No marked paper" hint={paper.message || "This paper was written on paper and marked by hand, so there is no marked paper to open."} /></Panel>
      </>,
      submission.assessment_title || "Paper and pen",
      submission.assessment_subject || undefined,
    );
  }

  if (!submission) {
    return shell(
      <Panel><EmptyState Icon={FileQuestion} title="Not taken yet" hint="You have not taken this assessment, so there is no paper to show." /></Panel>
    );
  }

  if (!released) {
    return shell(
      <Panel>
        <EmptyState Icon={Hourglass} title="Being marked" hint="Your paper has been submitted. The full marked paper appears here once results are released." />
      </Panel>,
      submission.assessment_title || "Marked paper",
    );
  }

  const correctCount = questions.filter((q) =>
    q.question_type === "essay" ? (q.marks_awarded ?? 0) >= q.max_marks : !!q.is_correct
  ).length;

  return shell(
    <>
      <MetricStrip
        items={[
          { label: "Score", value: fmtMark(score), suffix: ` / ${totalMarks || "—"}`, foot: "Marks awarded", Icon: FileCheck2 },
          { label: "Percentage", value: pct !== null ? fmt2(pct) : "—", suffix: pct !== null ? "%" : undefined, foot: grade.label === "—" ? "No total set" : grade.label, Icon: ListChecks },
          { label: "Full marks", value: correctCount, suffix: ` / ${questions.length}`, foot: "Questions with full marks", Icon: Check },
        ]}
      />

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, margin: "20px 0 12px" }}>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: "var(--text)" }}>Answer script</h2>
      </div>

      {questions.length === 0 ? (
        <Panel><EmptyState Icon={FileQuestion} title="No breakdown" hint="A question-by-question breakdown is not available for this paper." /></Panel>
      ) : (
        <div>
          {questions.map((q, idx) => <QuestionCard key={q.id} q={q} index={idx + 1} />)}
        </div>
      )}
    </>,
    submission.assessment_title || "Assessment",
    `${submission.assessment_subject || "—"} · Marked by ${submission.teacher_name || "your teacher"}`,
  );
}

/* One question: MCQ options against the correct answer, or the essay
   answer with the teacher's marking and remarks. */
function QuestionCard({ q, index }) {
  const isEssay = q.question_type === "essay";
  const correctFlag = isEssay ? (q.marks_awarded ?? 0) >= q.max_marks : !!q.is_correct;
  const attempted = isEssay ? !!(q.essay_answer && q.essay_answer.trim()) : !!q.selected_answer;

  return (
    <section className="mp-q" aria-label={`Question ${index}`}>
      <div className="mp-q-head">
        <div className="mp-q-num">Q{index}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="mp-q-text">{q.question_text}</div>
          {q.images?.length > 0 && (
            <div className="mp-q-imgs">
              {q.images.map((img) => <img key={img.id} src={resolveFileUrl(img.image_url)} alt="" />)}
            </div>
          )}
        </div>
        <div className="mp-q-mark">
          {!isEssay && attempted && <Mark ok={correctFlag} />}
          <span className="mp-q-score">{fmtMark(q.marks_awarded ?? 0)} / {fmtMark(q.max_marks)}</span>
        </div>
      </div>

      {!isEssay ? (
        <div className="mp-opts">
          {(q.options || []).map((opt) => {
            const isCorrectOpt = opt.option_label === q.correct_answer;
            const isSelectedOpt = opt.option_label === q.selected_answer;
            const state = isCorrectOpt ? "correct" : isSelectedOpt ? "wrong" : undefined;
            return (
              <div key={opt.option_label} className="mp-opt" data-state={state}>
                <span className="mp-opt-label">{opt.option_label}</span>
                <span style={{ flex: 1, minWidth: 0 }}>{opt.option_text}</span>
                {isSelectedOpt && <Badge>Your answer</Badge>}
                {isCorrectOpt && <Mark ok small />}
                {isSelectedOpt && !isCorrectOpt && <Mark ok={false} small />}
              </div>
            );
          })}
          {!q.selected_answer && (
            <div className="dc-inline" data-tone="warning" style={{ marginTop: 4 }}>You did not answer this question.</div>
          )}
        </div>
      ) : (
        <EssayAnswer q={q} />
      )}
    </section>
  );
}

/* Essay: the student's answer (tables and all) with the teacher's
   point-by-point marking laid over it, then the reasons. */
function EssayAnswer({ q }) {
  const highlights = Array.isArray(q.highlights) ? q.highlights : [];
  const hasMarkedHtml = highlights.length > 0 && !!q.highlighted_html;
  const answered = !isBlankAnswerHtml(q.essay_answer) || hasDrawing(q.essay_answer);

  // The saved marked-up HTML already has the highlights baked in; fall back
  // to the plain answer for work marked by an override score or the AI flow.
  // Music papers get the marker's overlay laid over each drawing. Every point
  // that earned nothing is shown as wrong, including older marking.
  const baseHtml = hasMarkedHtml
    ? sanitizeHtml(q.highlighted_html, { stripTitles: true })
    : answerToSafeHtml(q.essay_answer);
  const withWrongs = (() => {
    if (!answered || q.marks_awarded == null) return null;
    try {
      const res = applyAutoWrong(q.id ?? q.answer_id ?? 0, baseHtml, highlights, q.marks_awarded, q.max_marks);
      return res.changed ? res : null;
    } catch { return null; }
  })();
  const shownHighlights = withWrongs ? withWrongs.list : highlights;
  const answerHtml = withMusicOverlays(
    withWrongs ? sanitizeHtml(withWrongs.html, { stripTitles: true }) : baseHtml,
    q.music_annotations,
  );
  const modelHtml = q.model_answer_sheet ? answerToSafeHtml(q.model_answer_sheet) : "";

  const earned = shownHighlights.filter((h) => h.status === "correct").length;
  const remarksHtml = q.remarks ? answerToSafeHtml(q.remarks) : "";
  const hasRemarks = !!String(remarksHtml).replace(/<[^>]*>/g, "").trim();

  return (
    <div>
      <div className="mp-label">Your answer</div>
      {answered ? (
        <div className="mp-answer ruled-paper" dangerouslySetInnerHTML={{ __html: answerHtml }} />
      ) : (
        <div className="mp-answer ruled-paper" dangerouslySetInnerHTML={{ __html: blankXHtml(q.id ?? q.answer_id ?? 0) }} />
      )}

      {modelHtml && (
        <>
          <div className="mp-label">Model answer</div>
          <div className="mp-answer" dangerouslySetInnerHTML={{ __html: modelHtml }} />
        </>
      )}

      {shownHighlights.length > 0 && (
        <div className="mp-box">
          <div className="mp-box-head">
            How your answer was marked
            <span className="dc-muted" style={{ fontWeight: 400, fontSize: 12.5 }}>
              {earned} of {shownHighlights.length} point{shownHighlights.length === 1 ? "" : "s"} earned marks
            </span>
          </div>
          {shownHighlights.map((h, i) => {
            const ok = h.status === "correct";
            return (
              <div key={h.id || i} className="mp-point">
                <Mark ok={ok} small />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="mp-point-text">&ldquo;{h.text}&rdquo;</div>
                  {h.reason && <div className="mp-point-reason">{h.reason}</div>}
                </div>
                <span className="mp-point-mark" style={{ color: ok ? "var(--success)" : "var(--text-muted)" }}>
                  {ok ? `+${fmtMark(h.mark)}` : "0"}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {q.ai_points && Array.isArray(q.ai_points.criteria) && q.ai_points.criteria.length > 0 && (
        <div className="mp-box">
          <div className="mp-box-head">Marking points</div>
          {q.ai_points.adjusted && (
            <div className="mp-crit dc-muted" style={{ fontSize: 12.5 }}>
              Your teacher reviewed this answer and set the final mark, so only the points are shown here.
            </div>
          )}
          {q.ai_points.criteria.map((c, ci) => (
            <div key={ci} className="mp-crit">
              <div className="mp-crit-head">
                <span>{c.label}</span>
                {c.marks != null && <span className="dc-num">{fmtMark(c.marks)} / {fmtMark(c.max_marks)}</span>}
              </div>
              {c.points.map((pt, pi) => (
                <div key={pi} className="mp-crit-pt">
                  <Mark ok={!!pt.met} small />
                  <span style={{ flex: 1, color: pt.met ? "var(--text)" : "var(--text-secondary)" }}>{pt.text}</span>
                </div>
              ))}
              {c.explanation && <div className="mp-point-reason">{c.explanation}</div>}
            </div>
          ))}
        </div>
      )}

      {hasRemarks && (
        <div className="mp-remarks">
          <MessageSquareText size={15} color="var(--info)" style={{ marginTop: 2, flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="mp-remarks-title">Teacher's remarks</div>
            <div className="mp-answer" dangerouslySetInnerHTML={{ __html: remarksHtml }} />
          </div>
        </div>
      )}
    </div>
  );
}
