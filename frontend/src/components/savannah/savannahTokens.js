/* Savannah house-style tokens and shared rules for the on-screen documents (update 21).
   Same values as backend/utils/docKit/theme.js SAVANNAH and the rules in docKit/reportCard.js. */
export const SAV = {
  green: "#1F4D3A", green2: "#295C46", greenSoft: "#9FC0AE", greenTint: "#DCEBE2",
  terra: "#B5502B", ochre: "#D9A23A", ochreDark: "#9A6B12",
  cream: "#FBF6EC", sand: "#F1E7D3", ink: "#1C1917", body: "#292524",
  mid: "#57534E", muted: "#A8A29E", line: "#E7DCC6", white: "#FFFFFF",
};
export const BEADS = [SAV.terra, SAV.ochre, SAV.green, "#F4EBDD"];

export const A4W = 794;
export const A4H = 1123;

export const levelColour = (r) => (r >= 0.75 ? SAV.green : r >= 0.5 ? SAV.ochre : SAV.terra);
export const levelText = (r) => (r >= 0.75 ? SAV.green : r >= 0.5 ? SAV.ochreDark : SAV.terra);

/* Same rule as docKit/reportCard.js ladderOf: points ladder when the scale has points, else marks in 10 steps. */
export function ladderOf(s, maxPoints) {
  const hasScore = s && s.score !== null && s.score !== undefined && !Number.isNaN(Number(s.score));
  if (!hasScore) return { steps: maxPoints >= 4 ? maxPoints : 10, on: 0, ratio: 0 };
  if (maxPoints >= 4 && s.points !== null && s.points !== undefined && s.points !== "") {
    const p = Number(s.points);
    return { steps: maxPoints, on: Math.max(0, Math.min(maxPoints, Math.round(p))), ratio: p / maxPoints };
  }
  const sc = Number(s.score);
  return { steps: 10, on: Math.max(0, Math.min(10, Math.round(sc / 10))), ratio: sc / 100 };
}

export function initialsOf(name) {
  // same rule as backend/utils/docKit/draw.js initialsOf, so the screen crest and seal match the PDF
  const stop = new Set(["of", "the", "and", "&", "school", "secondary", "primary", "high", "academy", "college", "institute", "university", "girls", "boys", "mixed", "national", "county"]);
  const words = String(name || "").split(/\s+/).filter((w) => w && !stop.has(w.toLowerCase()));
  const pick = (words.length ? words : String(name || "D").split(/\s+/)).slice(0, 2).map((w) => w.charAt(0).toUpperCase()).join("");
  return pick || "D";
}

export const floor = (n) => Math.floor(Number(n) + 1e-9);
export const has = (v) => v !== null && v !== undefined && v !== "";

