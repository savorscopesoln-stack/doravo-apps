import React from "react";
import { Lock } from "lucide-react";
import { gridFor, lookups, slotMap, subjectLabel, cellDetail, cellClash, sameCards, byDay, periodCounts, teacherLabels, dayMasterModel } from "../../utils/timetableView";

/* =========================================================================
   TimetableGrid — one class / teacher / room week, rows = days, columns =
   the day's periods (breaks and lunch as narrow shaded columns).
   Read-only for teachers and students; on the admin editor a click on a
   card selects it and a click on a period moves (or swaps) the selection.
   WeekAgenda — course meetings (registration) as day columns.
========================================================================= */

export const TT_CSS = `
.tt-wrap { overflow-x: auto; border: 1px solid var(--border); border-radius: 10px; background: var(--card); }
.tt-grid { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; min-width: 760px; }
.tt-grid th, .tt-grid td { border-bottom: 1px solid var(--border); border-right: 1px solid var(--border); padding: 0; vertical-align: top; }
.tt-grid tr > *:last-child { border-right: 0; }
.tt-grid tbody tr:last-child > * { border-bottom: 0; }
.tt-grid thead th { background: var(--hover); font-size: 11.5px; font-weight: 600; color: var(--text-secondary); padding: 6px 4px; text-align: center; line-height: 1.3; }
.tt-grid thead th small { display: block; font-weight: 500; color: var(--text-muted); font-size: 10.5px; }
.tt-grid th.tt-day { width: 96px; text-align: left; padding: 8px 10px; font-size: 12.5px; color: var(--text); background: var(--hover); vertical-align: middle; }
.tt-grid .tt-gap { width: 30px; background: color-mix(in srgb, var(--hover) 70%, var(--border)); }
.tt-grid td.tt-gap { writing-mode: vertical-rl; transform: rotate(180deg); text-align: center; font-size: 10px; letter-spacing: .08em; color: var(--text-muted); text-transform: uppercase; vertical-align: middle; padding: 4px 0; }
.tt-cell { height: 58px; position: relative; }
.tt-cell .tt-card + .tt-card { margin-top: 0; }
.tt-cell.is-target { cursor: pointer; }
.tt-cell.is-target:hover { background: color-mix(in srgb, var(--primary) 6%, transparent); }
.tt-card { display: flex; flex-direction: column; gap: 1px; margin: 3px; padding: 5px 7px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--primary) 28%, var(--border)); background: color-mix(in srgb, var(--primary) 8%, var(--card)); min-height: 50px; box-sizing: border-box; text-align: left; font: inherit; color: var(--text); width: calc(100% - 6px); }
button.tt-card { cursor: pointer; }
.tt-card b { font-size: 12.5px; font-weight: 600; line-height: 1.25; display: flex; align-items: center; gap: 4px; }
.tt-card span { font-size: 11px; color: var(--text-muted); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.tt-card.is-selected { border-color: var(--primary); background: var(--primary-tint); box-shadow: 0 0 0 2px color-mix(in srgb, var(--primary) 30%, transparent); }
.tt-card.is-clash { border-color: var(--destructive); background: var(--destructive-tint); }
.tt-card.is-locked { border-style: dashed; }
.tt-free { display: block; height: 100%; }
.tt-card.is-compact { min-height: 0; padding: 3px 7px; }
.tt-card.is-compact + .tt-card.is-compact { margin-top: -1px; }
.tt-counts { margin-top: 12px; }
.tt-counts h3 { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--text); }
.tt-counts ul { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: 6px; }
.tt-counts li { display: inline-flex; align-items: baseline; gap: 6px; border: 1px solid var(--border); border-radius: 8px; padding: 5px 9px; font-size: 12.5px; background: var(--card); color: var(--text-secondary); }
.tt-counts li b { color: var(--text); font-weight: 600; }
.tt-counts li strong { color: var(--text); font-variant-numeric: tabular-nums; }
.tt-counts li small { color: var(--text-muted); font-size: 11.5px; }
.tt-counts li.is-short { border-color: color-mix(in srgb, var(--warning) 45%, var(--border)); background: var(--warning-tint); }
.tt-counts p { margin: 8px 0 0; font-size: 12px; color: var(--text-muted); }
.tt-agenda { display: grid; grid-template-columns: repeat(var(--tt-days, 5), minmax(150px, 1fr)); gap: 10px; overflow-x: auto; }
.tt-agenda-col { border: 1px solid var(--border); border-radius: 10px; background: var(--card); min-height: 120px; display: flex; flex-direction: column; }
.tt-agenda-col h3 { margin: 0; padding: 8px 12px; font-size: 12.5px; font-weight: 600; border-bottom: 1px solid var(--border); background: var(--hover); border-radius: 10px 10px 0 0; }
.tt-agenda-list { display: flex; flex-direction: column; gap: 8px; padding: 10px; }
.tt-agenda-item { border: 1px solid color-mix(in srgb, var(--primary) 28%, var(--border)); background: color-mix(in srgb, var(--primary) 7%, var(--card)); border-radius: 8px; padding: 7px 9px; font-size: 12px; line-height: 1.4; }
.tt-agenda-item b { display: block; font-size: 12.5px; }
.tt-agenda-item small { color: var(--text-muted); display: block; }
.tt-agenda-empty { color: var(--text-muted); font-size: 12px; padding: 10px 12px; }
.tt-daym { display: flex; flex-direction: column; gap: 16px; }
.tt-daym h3 { margin: 0 0 6px; font-size: 14px; font-weight: 600; color: var(--text); display: flex; align-items: baseline; gap: 8px; }
.tt-daym h3 small { font-size: 12px; font-weight: 500; color: var(--text-muted); }
.tt-daym .tt-grid { min-width: 860px; }
.tt-daym .tt-grid th.tt-day { width: 120px; }
.tt-daym .tt-cell { height: 50px; }
.tt-daym .tt-card { min-height: 42px; padding: 4px 6px; }
.tt-daym .tt-card b { font-size: 12px; }
.tt-daym .tt-card span { font-size: 10.5px; -webkit-line-clamp: 1; }
.tt-daym .tt-card + .tt-card { margin-top: -1px; min-height: 0; }
`;

export default function TimetableGrid({ project, placements, kind, id, selectedCardId, clashCardIds, onCardClick, onCellClick, label }) {
  if (!project) return null;
  const L = lookups(project);
  const { slotOfPeriod } = slotMap(project.periods);
  const grid = gridFor(project, placements, kind, id);
  const editable = !!onCellClick;
  const clash = new Set(clashCardIds || []);

  return (
    <div className="tt-wrap">
      <table className="tt-grid" data-no-export aria-label={label || "Timetable"}>
        <thead>
          <tr>
            <th className="tt-day" scope="col">Day</th>
            {project.periods.map((p, pi) => (p.kind === "lesson"
              ? <th key={pi} scope="col">{p.label}{p.start && <small>{p.start}–{p.end}</small>}</th>
              : <th key={pi} className="tt-gap" scope="col" aria-label={p.label} />))}
          </tr>
        </thead>
        <tbody>
          {project.days.map((d, di) => {
            const cells = [];
            let skip = 0;
            project.periods.forEach((p, pi) => {
              if (skip > 0) { skip--; return; }
              if (p.kind !== "lesson") {
                cells.push(<td key={pi} className="tt-gap">{di === 0 ? p.label : ""}</td>);
                return;
              }
              const slot = slotOfPeriod.get(pi);
              const here = grid[di][slot] || [];
              // a double (or a split double: the same cards) whose next period is the very next column spans both columns
              const first = here.length && here.every((x) => x.part === 0) ? here[0] : null;
              let span = 1;
              if (first && first.card.len > 1 && here.every((x) => x.card.len === first.card.len)) {
                for (let k = 1; k < first.card.len; k++) {
                  const nextP = pi + k;
                  if (project.periods[nextP] && project.periods[nextP].kind === "lesson" && sameCards(here, grid[di][slot + k])) span++;
                  else break;
                }
              }
              skip = span - 1;
              const target = editable ? () => onCellClick(di, slot, here) : undefined;
              cells.push(
                <td key={pi} colSpan={span} className={`tt-cell${editable ? " is-target" : ""}`} onClick={target}>
                  {here.length === 0 ? <span className="tt-free" /> : here.map((x) => {
                    const cls = `tt-card${kind === "department" ? " is-compact" : ""}${x.card.id === selectedCardId ? " is-selected" : ""}${clash.has(x.card.id) || cellClash(here, kind) ? " is-clash" : ""}${x.placement.locked ? " is-locked" : ""}`;
                    const dept = kind === "department";
                    const full = (L.subjects.get(String(x.card.subjectId)) || {}).name || "";
                    const who = x.card.teacherIds.map((t) => (L.teachers.get(String(t)) || {}).name || t).join(", ");
                    const tip = [full, who].filter(Boolean).join(" · ");
                    const inner = (
                      <>
                        <b>{x.placement.locked && <Lock size={11} aria-label="Locked" />}{dept ? (teacherLabels(L, x.card.teacherIds) || "No teacher") : subjectLabel(L, x.card)}</b>
                        <span>{cellDetail(L, x.card, kind)}</span>
                      </>
                    );
                    return onCardClick
                      ? <button key={x.card.id + x.part} type="button" className={cls} title={tip} onClick={(e) => { e.stopPropagation(); onCardClick(x.card, x.placement); }} aria-pressed={x.card.id === selectedCardId}>{inner}</button>
                      : <div key={x.card.id + x.part} className={cls} title={tip}>{inner}</div>;
                  })}
                </td>
              );
            });
            return <tr key={d}><th scope="row" className="tt-day">{d}</th>{cells}</tr>;
          })}
        </tbody>
      </table>
    </div>
  );
}

/* Master timetable per day (update 22): for each chosen day, every class (or teacher) down the side and the
   day's periods across — e.g. Monday: Form 1 East … Form 4 West with all their lessons. `days` = day indexes
   (default: the whole week, one table per day). Read-only overview; a click on a card selects it (so the admin
   can lock it or take it off), moving is done on the class / teacher view. */
export function DayMasterGrid({ project, placements, rowsKind = "class", days, selectedCardId, onCardClick }) {
  if (!project) return null;
  const L = lookups(project);
  const model = dayMasterModel(project, placements, rowsKind, days);
  const word = rowsKind === "teacher" ? "Teacher" : rowsKind === "room" ? "Room" : "Class";
  if (!model.days.length) return <p className="tt-agenda-empty">This timetable has no school days.</p>;
  return (
    <div className="tt-daym">
      {model.days.map((day) => (
        <section key={day.index} aria-label={`${day.name}: all ${word.toLowerCase()}es`}>
          <h3>{day.name}<small>{day.rows.length} {rowsKind === "class" ? "classes" : `${word.toLowerCase()}s`} · {day.lessonCount} lesson periods</small></h3>
          <div className="tt-wrap">
            <table className="tt-grid" data-no-export aria-label={`Master timetable for ${day.name}`}>
              <thead>
                <tr>
                  <th className="tt-day" scope="col">{word}</th>
                  {model.periods.map((p, pi) => (p.kind === "lesson"
                    ? <th key={pi} scope="col">{p.label}{p.start && <small>{p.start}–{p.end}</small>}</th>
                    : <th key={pi} className="tt-gap" scope="col" aria-label={p.label} />))}
                </tr>
              </thead>
              <tbody>
                {day.rows.map((row, ri) => (
                  <tr key={row.id}>
                    <th scope="row" className="tt-day">{row.name}</th>
                    {row.cells.map((cell) => {
                      if (cell.kind === "break") return <td key={cell.period} className="tt-gap">{ri === 0 ? cell.label : ""}</td>;
                      const clash = cellClash(cell.entries.map((e) => ({ card: e.card })), rowsKind);
                      return (
                        <td key={cell.period} colSpan={cell.span} className="tt-cell">
                          {cell.entries.length === 0 ? <span className="tt-free" /> : cell.entries.map((e) => {
                            const cls = `tt-card${e.card.id === selectedCardId ? " is-selected" : ""}${clash ? " is-clash" : ""}${e.placement.locked ? " is-locked" : ""}`;
                            const full = (L.subjects.get(String(e.card.subjectId)) || {}).name || "";
                            const who = e.card.teacherIds.map((t) => (L.teachers.get(String(t)) || {}).name || t).join(", ");
                            const tip = [full, who, e.room].filter(Boolean).join(" · ");
                            const inner = (<><b>{e.placement.locked && <Lock size={11} aria-label="Locked" />}{e.subject}</b><span>{e.detail}</span></>);
                            return onCardClick
                              ? <button key={e.card.id} type="button" className={cls} title={tip} aria-pressed={e.card.id === selectedCardId} onClick={() => onCardClick(e.card, e.placement)}>{inner}</button>
                              : <div key={e.card.id} className={cls} title={tip}>{inner}</div>;
                          })}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

/* Course meetings as day columns. rows = [{ day, start, end, code, title, venue, kind }] */
/* "Periods a week": how many times each subject (lesson) appears for this class / teacher / room / department. */
export function PeriodCounts({ project, placements, kind, id, title }) {
  if (!project || !id) return null;
  const rows = periodCounts(project, placements, kind, id);
  if (!rows.length) return null;
  const total = rows.reduce((a, r) => a + r.placed, 0);
  const short = rows.filter((r) => r.placed < r.needed);
  return (
    <section className="tt-counts" aria-label={title || "Periods a week"}>
      <h3>{title || "Periods a week"} · {total}</h3>
      <ul>
        {rows.map((r) => (
          <li key={r.key} className={r.placed < r.needed ? "is-short" : undefined} title={`${r.name}${r.detail ? ` · ${r.detail}` : ""}: ${r.placed} of ${r.needed} periods placed`}>
            <b>{r.label}</b><strong>{r.placed < r.needed ? `${r.placed} of ${r.needed}` : r.placed}</strong>{kind !== "class" && r.detail && <small>{r.detail}</small>}
          </li>
        ))}
      </ul>
      {short.length > 0 && <p>{short.length} lesson{short.length === 1 ? " is" : "s are"} short of the periods set for {short.length === 1 ? "it" : "them"}; they are in the left-over list.</p>}
    </section>
  );
}

export function WeekAgenda({ rows, days, extra }) {
  const groups = byDay(rows, days);
  const shown = groups.filter((g, i) => i < 5 || g.items.length);
  return (
    <div className="tt-agenda" style={{ "--tt-days": shown.length }}>
      {shown.map((g) => (
        <div key={g.day} className="tt-agenda-col">
          <h3>{g.day}</h3>
          {g.items.length ? (
            <div className="tt-agenda-list">
              {g.items.map((m, i) => (
                <div key={i} className="tt-agenda-item">
                  <small>{m.start}–{m.end}</small>
                  <b>{m.code} {m.title}</b>
                  <small>{[m.kind, m.venue].filter(Boolean).join(" · ")}</small>
                  {extra && extra(m)}
                </div>
              ))}
            </div>
          ) : <p className="tt-agenda-empty">Nothing</p>}
        </div>
      ))}
    </div>
  );
}
