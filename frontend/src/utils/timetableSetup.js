/* =========================================================================
   Pure helpers for the timetable SETUP editor (TimetableGenerator.jsx):
     - the week builder: lesson length, lessons a day, breaks / lunch / games
       -> the periods of the day with their times;
     - subject initials and teacher codes filled in automatically;
     - Lessons tab rows: ONE row = one subject for one or more classes.
       "Separately": each class has its own lesson, with the teacher chosen
       for it among the row's teachers. "Together": one combined lesson for
       all the classes at the same time. Lessons of a row share `row`.
   No React here, so it can be tested with node.
========================================================================= */

/* ---------------- week builder ---------------- */
export const PERIOD_KINDS = [["lesson", "Lesson"], ["break", "Break"], ["lunch", "Lunch"], ["games", "Games"]];
export const BREAK_KINDS = PERIOD_KINDS.filter(([k]) => k !== "lesson");
const KIND_NAME = { break: "Break", lunch: "Lunch", games: "Games" };

export const toMin = (t) => { const m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "")); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
export const fmtMin = (n) => `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

export const DEFAULT_DAY = {
  start: "08:00", length: 40, lessons: 8,
  breaks: [
    { name: "Short break", kind: "break", after: 2, minutes: 10 },
    { name: "Break", kind: "break", after: 4, minutes: 30 },
    { name: "Lunch", kind: "lunch", after: 6, minutes: 60 },
    { name: "Games", kind: "games", after: 8, minutes: 60 },
  ],
};

/* Read the builder settings back from existing periods (so it opens with what the school already has). */
export function dayFromPeriods(periods) {
  const list = Array.isArray(periods) ? periods : [];
  const lessons = list.filter((p) => p.kind === "lesson");
  if (!lessons.length) return JSON.parse(JSON.stringify(DEFAULT_DAY));
  const first = lessons[0];
  const len = toMin(first.end) != null && toMin(first.start) != null ? toMin(first.end) - toMin(first.start) : DEFAULT_DAY.length;
  const breaks = [];
  let n = 0;
  for (const p of list) {
    if (p.kind === "lesson") { n++; continue; }
    const mins = toMin(p.end) != null && toMin(p.start) != null ? toMin(p.end) - toMin(p.start) : 30;
    breaks.push({ name: p.label || KIND_NAME[p.kind] || "Break", kind: KIND_NAME[p.kind] ? p.kind : "break", after: n, minutes: mins > 0 ? mins : 30 });
  }
  const start = list[0] && toMin(list[0].start) != null ? list[0].start : DEFAULT_DAY.start;
  return { start, length: len > 0 ? len : DEFAULT_DAY.length, lessons: lessons.length, breaks };
}

/* Settings -> { periods, error, ends }. Lessons are numbered 1, 2, 3 ...; breaks go after the lesson chosen (0 = before the first). */
export function buildDay(d) {
  const start = toMin(d.start);
  const length = Math.round(Number(d.length));
  const lessons = Math.round(Number(d.lessons));
  if (start == null) return { periods: [], error: "Set when the first lesson starts." };
  if (!(length >= 10 && length <= 180)) return { periods: [], error: "A lesson lasts 10 to 180 minutes." };
  if (!(lessons >= 1 && lessons <= 16)) return { periods: [], error: "A day has 1 to 16 lessons." };
  const breaks = (d.breaks || []).map((b, i) => ({ ...b, i, after: Math.round(Number(b.after)), minutes: Math.round(Number(b.minutes)) }));
  for (const b of breaks) {
    if (!(b.minutes >= 5 && b.minutes <= 240)) return { periods: [], error: `${b.name || "A break"}: 5 to 240 minutes.` };
    if (!(b.after >= 0 && b.after <= lessons)) return { periods: [], error: `${b.name || "A break"}: choose when it comes.` };
  }
  if (breaks.length > 6) return { periods: [], error: "At most 6 breaks a day." };
  breaks.sort((a, b) => a.after - b.after || a.i - b.i);
  const periods = [];
  let t = start;
  const add = (label, kind, mins) => { periods.push({ label, start: fmtMin(t), end: fmtMin(t + mins), kind }); t += mins; };
  const breaksAfter = (n) => breaks.filter((b) => b.after === n).forEach((b) => add(String(b.name || KIND_NAME[b.kind] || "Break").slice(0, 20), KIND_NAME[b.kind] ? b.kind : "break", b.minutes));
  breaksAfter(0);
  for (let n = 1; n <= lessons; n++) { add(String(n), "lesson", length); breaksAfter(n); }
  if (t > 23 * 60 + 59) return { periods: [], error: "The day runs past midnight. Shorten the lessons or breaks." };
  return { periods, error: "", ends: fmtMin(t) };
}

/* ---------------- subject initials, teacher codes ---------------- */
const KNOWN = {
  mathematics: "MAT", maths: "MAT", math: "MAT", english: "ENG", kiswahili: "KIS", biology: "BIO", chemistry: "CHEM", physics: "PHY",
  history: "HIST", "history and government": "HIST", "history & government": "HIST", geography: "GEO",
  "christian religious education": "CRE", "islamic religious education": "IRE", "hindu religious education": "HRE",
  "business studies": "BST", business: "BST", agriculture: "AGR", "computer studies": "COMP", computer: "COMP", "computer science": "COMP",
  "home science": "HSC", "physical education": "PE", "physical education and sports": "PE", french: "FRE", german: "GER", arabic: "ARB",
  music: "MUS", "art and design": "ART", art: "ART", "life skills": "LS", "pastoral programme of instruction": "PPI",
  "integrated science": "ISC", "social studies": "SST", "pre-technical studies": "PTS", "creative arts and sports": "CAS",
  "religious education": "RE", "health education": "HE", "community service learning": "CSL", "sign language": "KSL",
  "kenya sign language": "KSL", "visual arts": "VA", "performing arts": "PA", literature: "LIT", "english literature": "LIT",
};
const SMALL = new Set(["and", "of", "the", "&", "for", "in"]);

/* Initials for a subject name: the usual Kenyan short form when known, else the initials or the first letters. */
export function subjectInitials(name) {
  const s = String(name || "").trim();
  if (!s) return "";
  const k = s.toLowerCase().replace(/\s+/g, " ");
  if (KNOWN[k]) return KNOWN[k];
  const words = s.split(/[\s/-]+/).filter((w) => w && !SMALL.has(w.toLowerCase()));
  if (words.length >= 2) return words.map((w) => w[0]).join("").slice(0, 4).toUpperCase();
  return s.replace(/[^A-Za-z0-9]/g, "").slice(0, 3).toUpperCase();
}

/* A code not yet used: OJ, OJ2, OJ3 ... */
const uniqueCode = (base, used) => {
  let code = base || "X";
  for (let n = 2; used.has(code.toUpperCase()); n++) code = `${base}${n}`;
  used.add(code.toUpperCase());
  return code;
};

/* Fill EMPTY subject initials; keeps the ones already set. -> subjects[] */
export function fillSubjectInitials(subjects) {
  const used = new Set((subjects || []).map((s) => String(s.short || "").toUpperCase()).filter(Boolean));
  return (subjects || []).map((s) => (String(s.short || "").trim() ? s : { ...s, short: uniqueCode(subjectInitials(s.name), used) }));
}

export const nameInitials = (name) => String(name || "").replace(/^(mr|mrs|ms|miss|dr|prof|sir|madam|tr|teacher)\.?\s+/i, "")
  .split(/[\s.]+/).filter(Boolean).map((w) => w[0]).join("").slice(0, 3).toUpperCase();

/* Fill EMPTY teacher codes with initials ("Otieno J." -> OJ) or numbers (1, 2, 3 ... in list order). -> teachers[] */
export function fillTeacherCodes(teachers, how = "initials") {
  const used = new Set((teachers || []).map((t) => String(t.code || "").toUpperCase()).filter(Boolean));
  let n = 0;
  return (teachers || []).map((t) => {
    if (String(t.code || "").trim()) return t;
    if (how === "numbers") { do { n++; } while (used.has(String(n))); used.add(String(n)); return { ...t, code: String(n) }; }
    return { ...t, code: uniqueCode(nameInitials(t.name), used) };
  });
}

/* Codes used by more than one teacher -> [code] */
export function duplicateCodes(teachers) {
  const m = new Map();
  (teachers || []).forEach((t) => { const c = String(t.code || "").trim().toUpperCase(); if (c) m.set(c, (m.get(c) || 0) + 1); });
  return [...m.entries()].filter(([, n]) => n > 1).map(([c]) => c);
}

/* ---------------- Lessons rows ---------------- */
export const rowKeyOf = (l) => l.row || `L:${l.id}`;

/* lessons -> rows [{ key, members, first, together, classIds, assigned: Map(classId -> teacherIds), pool }] in list order */
export function lessonRows(lessons) {
  const m = new Map();
  (lessons || []).forEach((l) => { const k = rowKeyOf(l); if (!m.has(k)) m.set(k, []); m.get(k).push(l); });
  return [...m.entries()].map(([key, members]) => {
    const first = members[0];
    const together = members.length === 1 && ((first.classIds || []).length > 1 || !!first.combined);
    const classIds = [...new Set(members.flatMap((l) => l.classIds || []))];
    const assigned = new Map();
    if (!together) members.forEach((l) => (l.classIds || []).forEach((c) => assigned.set(c, l.teacherIds || [])));
    const pool = [...new Set([...(first.rowTeachers || []), ...members.flatMap((l) => l.teacherIds || [])])];
    return { key, members, first, together, classIds, assigned, pool };
  });
}

/* Replace the lessons of one row by `members`, where the row was (new rows go to the end). */
export function replaceRow(lessons, key, members) {
  const list = lessons || [];
  const at = list.findIndex((l) => rowKeyOf(l) === key);
  const rest = list.filter((l) => rowKeyOf(l) !== key);
  const pos = at < 0 ? rest.length : list.slice(0, at).filter((l) => rowKeyOf(l) !== key).length;
  return [...rest.slice(0, pos), ...members, ...rest.slice(pos)];
}

export function nextId(prefix, taken) {
  let n = taken.size + 1;
  while (taken.has(`${prefix}${n}`)) n++;
  taken.add(`${prefix}${n}`);
  return `${prefix}${n}`;
}
export const newRowKey = (lessons) => nextId("W", new Set((lessons || []).map(rowKeyOf)));

/* The teacher a class gets in a row: the only one, or the one of the row's teachers set to teach that class. */
export function teacherFor(classId, pool, teachers) {
  if (pool.length === 1) return pool[0];
  const byId = new Map((teachers || []).map((t) => [String(t.id), t]));
  const fit = pool.filter((id) => ((byId.get(String(id)) || {}).classIds || []).includes(classId));
  return fit.length === 1 ? fit[0] : "";
}

const shared = (first, key, pool) => ({
  subjectId: first.subjectId, roomId: first.roomId || null, perWeek: first.perWeek, doubles: first.doubles || 0, pattern: first.pattern || "",
  group: first.group || "", together: first.together || "", row: key, rowTeachers: pool,
});

/* Build a row's lessons from its settings. -> lessons of the row
   s = { key, first, together, classIds, pool, assigned: Map(classId -> teacherIds) }; `allLessons` for new ids. */
export function rowLessons(s, allLessons, teachers) {
  const key = s.key.startsWith("L:") ? newRowKey(allLessons) : s.key;
  const base = shared(s.first, key, s.pool);
  if (s.together) return [{ ...s.first, ...base, classIds: s.classIds, teacherIds: s.pool, combined: true }];
  if (!s.classIds.length) return [{ ...s.first, ...base, classIds: [], teacherIds: [], combined: false }];
  const taken = new Set((allLessons || []).map((l) => String(l.id)));
  const byClass = new Map();
  (s.members || []).forEach((l) => (l.classIds || []).forEach((c) => { if (!byClass.has(c)) byClass.set(c, l); }));
  const usedIds = new Set();
  return s.classIds.map((c) => {
    const old = byClass.get(c);
    const id = old && !usedIds.has(old.id) ? old.id : (s.first && !usedIds.has(s.first.id) && !byClass.size ? s.first.id : nextId("L", taken));
    usedIds.add(id);
    let tids = s.assigned && s.assigned.has(c) ? s.assigned.get(c) : null;
    const chosenNone = Array.isArray(tids) && tids.length === 0; // "No teacher" picked on purpose
    if (tids == null) { const t = teacherFor(c, s.pool, teachers); tids = t ? [t] : []; }
    tids = tids.filter((t) => s.pool.includes(t));
    if (!tids.length && !chosenNone) { const t = teacherFor(c, s.pool, teachers); if (t) tids = [t]; }
    return { ...(old || s.first), ...base, id, classIds: [c], teacherIds: tids, combined: false };
  });
}

/* What is missing or wrong in a row -> [message] */
/* Older projects keep one lesson per class. Group the single-class lessons of a subject that share the same
   periods, doubles, pattern, room, group and run-together name into one row (each class still has its own
   lessons and teacher). Nothing is scheduled differently; only the Lessons screen gets shorter. */
export function groupIntoRows(lessons) {
  const list = (lessons || []).map((l) => ({ ...l }));
  const taken = new Set(list.map(rowKeyOf));
  const buckets = new Map();
  for (const l of list) {
    if (l.row || (l.classIds || []).length !== 1) continue;
    const k = [l.subjectId, Number(l.perWeek) || 0, Number(l.doubles) || 0, l.pattern || "", l.roomId || "", l.group || "", l.together || ""].join("|");
    if (!buckets.has(k)) buckets.set(k, []);
    buckets.get(k).push(l);
  }
  let rows = 0;
  for (const members of buckets.values()) {
    if (members.length < 2) continue;
    const key = nextId("W", taken); taken.add(key); rows++;
    const pool = [...new Set(members.flatMap((m) => m.teacherIds || []))];
    members.forEach((m) => { m.row = key; m.rowTeachers = pool; });
  }
  // keep the members of each row next to each other, in the place of the first one
  const out = []; const seen = new Set();
  for (const l of list) {
    const k = rowKeyOf(l);
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(...list.filter((x) => rowKeyOf(x) === k));
  }
  return { lessons: out, rows };
}

export function rowProblems(row, { classes = [], teachers = [] } = {}) {
  const out = [];
  const nm = (list, id) => (list.find((x) => String(x.id) === String(id)) || {}).name || id;
  if (!row.classIds.length) out.push("Choose the classes.");
  if (!row.pool.length) out.push("Choose the teachers.");
  else if (!row.together) {
    const none = row.classIds.filter((c) => !(row.assigned.get(c) || []).length);
    if (none.length) out.push(`No teacher for ${none.map((c) => nm(classes, c)).join(", ")}.`);
  }
  void teachers;
  return out;
}
