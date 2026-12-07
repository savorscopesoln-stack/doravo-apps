/* =========================================================
   INSTITUTION PROFILE (frontend)
   The institution type Finance chose (Teacher Training College,
   Primary / Junior / Senior School (CBE), TVET, TTI, or an
   international curriculum: Cambridge, Pearson Edexcel, IB,
   American) arrives with the public
   GET /api/school-settings as settings.institutionType and
   settings.institutionOptions. This module turns it into what the
   screens need: wording (learner / trainee / student, learning area /
   unit / subject), the report layout and whether positions show.

   Data: config/institutionProfiles.json, identical to
   backend/utils/institutionProfiles.data.json (a backend test checks).
   Anything unknown or missing falls back to "ttc", which is exactly
   how the system behaved before institution types existed.
========================================================= */
import DATA from "../config/institutionProfiles.json";

export const INSTITUTION_TYPES = DATA.order;
export const DEFAULT_INSTITUTION_TYPE = DATA.defaultType;
export const PROFILE_DATA = DATA;

export const normaliseInstitutionType = (key) => (key && Object.prototype.hasOwnProperty.call(DATA.types, key) ? key : DATA.defaultType);

/* The school's own choices inside its type (School Settings -> Curriculum setup; backend
   utils/curriculumOptions.js normalises them, so GET /api/school-settings always sends a full object). */
const CURRICULUM_DEFAULTS = { igcsePassGrade: "C", boundaries: {}, cbetTheoryWeight: DATA.cbet.defaultTheoryWeight, competencyRaters: "class_teacher", pciMode: "off", timetableMode: "fixed", setupDone: false };
export function curriculumOf(key, raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const d = { ...CURRICULUM_DEFAULTS, timetableMode: key === "tvet" ? "both" : "fixed" };
  return {
    ...d,
    ...Object.fromEntries(Object.entries(r).filter(([k, v]) => k in d && v != null)),
    boundaries: r.boundaries && typeof r.boundaries === "object" ? r.boundaries : {},
  };
}

/** Everything a screen needs about one institution, from the School Settings row. */
export function getInstitutionProfile(settings) {
  const key = normaliseInstitutionType(settings?.institutionType);
  const t = DATA.types[key];
  const opts = settings?.institutionOptions && typeof settings.institutionOptions === "object" ? settings.institutionOptions : {};
  const showPositions = typeof opts.showPositions === "boolean" ? opts.showPositions : !!t.report.positions;
  return {
    key,
    isTtc: key === "ttc",
    isCbe: !!t.competencies, // CBE: primary, junior, senior (core competencies + values on the report)
    competencies: !!t.competencies,
    cbetComponents: !!t.cbetComponents, // TVET: theory / practical unit mark sheet
    family: t.family || "kenya",
    isInternational: t.family === "international",
    gradeHeader: t.report.gradeHeader || null,
    pointsHeader: t.report.pointsHeader || null,
    isCbet: t.report.layout === "competence",
    label: t.label,
    short: t.short,
    layout: t.report.layout, // "knec_legacy" (TTC, unchanged) | "levels" | "competence"
    totals: t.report.totals, // "marks" | "points" | "gpa" | "none"
    showPositions,
    terms: t.terms,
    levels: t.levels,
    assessment: t.assessment,
    gradingPresets: t.gradingPresets,
    rubricTemplates: t.rubricTemplates,
    curriculum: curriculumOf(key, settings?.curriculumOptions),
  };
}

/* The grade that is the pass on scales a school may re-cut (same as backend utils/curriculumOptions.js). */
const PASS_GRADE = { gcse_9to1: "4", ib_1to7: "4", alevel_astar_e: "E" };

/** A grading preset in the shape of the Grading System form (minScore etc. as strings like the form keeps them).
    With `curriculum` (profile.curriculum) the school's own boundaries and IGCSE pass grade apply. */
export function gradingPresetForForm(presetKey, curriculum) {
  let p = DATA.gradingPresets[presetKey];
  if (!p) return null;
  const mins = curriculum?.boundaries?.[presetKey] || null;
  if (mins) {
    const map = new Map();
    const gradeBands = p.gradeBands.map((b) => { const v = mins[b.grade]; if (!Number.isInteger(v)) return { ...b }; map.set(b.minScore, v); return { ...b, minScore: v }; });
    const overallBands = p.overallBands.map((b) => (map.has(b.minScore) ? { ...b, minScore: map.get(b.minScore) } : { ...b }));
    p = { ...p, gradeBands, overallBands };
  }
  const passGrade = presetKey === "cambridge_igcse" ? (curriculum?.igcsePassGrade || "C") : (curriculum ? PASS_GRADE[presetKey] : null);
  const passBand = passGrade && p.gradeBands.find((b) => b.grade === passGrade);
  return {
    systemName: p.name,
    passMark: passBand ? passBand.minScore : p.passMark,
    totalMarks: "",
    minFailsForOverallFail: p.minFailsForOverallFail ?? "",
    failOverallLabel: p.failOverallLabel || "FAIL",
    gradeBands: p.gradeBands.map((b) => ({ ...b })),
    overallBands: p.overallBands.map((b) => ({ ...b })),
  };
}

export const gradingPresetList = (keys) => (keys || Object.keys(DATA.gradingPresets))
  .filter((k) => DATA.gradingPresets[k])
  .map((k) => ({ key: k, name: DATA.gradingPresets[k].name, desc: DATA.gradingPresets[k].desc }));

/** A rubric template as an LMS rubric editor draft (criteria x levels, points as strings). */
export function rubricTemplateDraft(key) {
  const t = DATA.rubricTemplates[key];
  if (!t) return null;
  const r2 = (n) => Math.round(n * 100) / 100;
  return {
    id: null,
    title: t.title,
    description: t.description || "",
    criteria: t.criteria.map((c) => ({
      title: c.title,
      description: c.description || "",
      weight: String(c.weight),
      outcomeIds: [],
      levels: t.levels.map(([label, description, share]) => ({ label, description: description || "", points: String(r2(c.weight * share)) })),
    })),
  };
}

export const rubricTemplateList = (keys) => (keys || Object.keys(DATA.rubricTemplates))
  .filter((k) => DATA.rubricTemplates[k])
  .map((k) => ({ key: k, title: DATA.rubricTemplates[k].title, description: DATA.rubricTemplates[k].description || "" }));

/* ---- Report-table columns per layout (shared by StudentReport and the admin report cards) ----
   TTC ("knec_legacy") keeps the original headings; callers keep their original cells for it. */
export function reportColumns(profile, hasPoints) {
  if (profile.layout === "knec_legacy") return { subject: "Learning Area / Subject", c3: "Points", c4: "Description", c5: "Remarks" };
  if (profile.isCbet) return { subject: profile.terms.subject, c3: "Rating", c4: "Competence", c5: "Remarks" };
  if (hasPoints) return { subject: profile.terms.subject, c3: profile.gradeHeader || "Level", c4: profile.pointsHeader || "Points", c5: "Description" };
  return { subject: profile.terms.subject, c3: profile.gradeHeader || "Grade", c4: "Description", c5: "Remarks" };
}

/** Cells for one graded score; g = getGradeForScore(score, gradingSystem). */
export function reportCells(profile, hasPoints, g) {
  if (profile.isCbet) return { c3: g.label, c4: g.grade, c5: g.remark };
  if (hasPoints) return { c3: g.grade, c4: g.points != null ? String(g.points) : "—", c5: [g.label, g.remark].filter(Boolean).join(" · ") };
  return { c3: g.grade || g.label, c4: g.label, c5: g.remark };
}

/** One-line legend of the scale, e.g. "EE1 90–100 (8) · EE2 75–89 (7) …" (CBE) or "Attained Mastery 80–100 …" (CBET). */
export function scaleLegend(profile, gradingSystem, hasPoints) {
  const bands = [...(gradingSystem?.gradeBands || [])].filter((b) => Number.isFinite(Number(b.minScore))).sort((a, b) => Number(b.minScore) - Number(a.minScore));
  if (!bands.length) return "";
  const seen = new Set();
  const parts = bands.map((b, i) => {
    const hi = i === 0 ? 100 : Number(bands[i - 1].minScore) - 1;
    const name = profile.isCbet ? b.label : (b.grade || b.label);
    const pts = !profile.isCbet && b.points != null && b.points !== "" ? ` (${b.points})` : "";
    const k = `${name}${pts}`;
    if (seen.has(k)) return null;
    seen.add(k);
    return `${name} ${Number(b.minScore)}–${hi}${pts}`;
  }).filter(Boolean);
  return parts.join(" · ") + (profile.isCbet ? ". C = Competent; NYC = Not Yet Competent." : hasPoints ? " (points)." : ".");
}

/** Hub tabs that only make sense for some institution types (moduleHubs.js `needs`). */
export function profileAllowsTab(tab, profile) {
  if (!tab || !tab.needs) return true;
  if (tab.needs === "competencies") return !!profile?.competencies;
  if (tab.needs === "cbet") return !!profile?.cbetComponents;
  const mode = profile?.curriculum?.timetableMode || "fixed";
  if (tab.needs === "tt_fixed") return mode === "fixed" || mode === "both";
  if (tab.needs === "tt_registration") return mode === "registration" || mode === "both";
  return true;
}

/** The CBE competency / values catalogue and the CBET weights (same data the server validates against). */
export const CBE_CATALOG = DATA.cbe;
export const CBET_CONFIG = DATA.cbet;

/** Terms to pick from on the competency and CBET screens. */
export const periodOptions = (profile) => (String(profile?.terms?.period || "Term").toLowerCase() === "semester"
  ? ["Semester 1", "Semester 2"]
  : ["Term 1", "Term 2", "Term 3"]);
