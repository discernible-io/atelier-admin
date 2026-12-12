/** Calendar-day helpers and list-row background tones from `due_date`. */

const DAY_MS = 86400000;
/** Horizon (days ahead) for continuous green/blue grades beyond urgency buckets. */
const FAR_HORIZON_DAYS = 180;

/**
 * Parse a piece `due_date` (YYYY-MM-DD, optional time suffix) as a local calendar day.
 * @param {unknown} value
 * @returns {Date | null}
 */
export function parseDueDate(value) {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(raw);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date;
}

/**
 * Whole calendar days from local today until due (negative = overdue).
 * @param {unknown} dueDate
 * @param {Date} [today]
 * @returns {number | null}
 */
export function daysUntilDue(dueDate, today = new Date()) {
  const due = parseDueDate(dueDate);
  if (!due) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((due.getTime() - start.getTime()) / DAY_MS);
}

function clamp01(n) {
  if (n <= 0) return 0;
  if (n >= 1) return 1;
  return n;
}

/** Linear RGB mix; channels are 0–255. */
function mixRgb(a, b, t) {
  const u = clamp01(t);
  const r = Math.round(a[0] + (b[0] - a[0]) * u);
  const g = Math.round(a[1] + (b[1] - a[1]) * u);
  const bl = Math.round(a[2] + (b[2] - a[2]) * u);
  return `rgb(${r}, ${g}, ${bl})`;
}

// Soft pastels so row text stays readable on --ink.
const TASKS_OVERDUE = "rgb(239, 154, 154)"; // red
const TASKS_TODAY = "rgb(255, 183, 77)"; // orange
const TASKS_WEEK = "rgb(255, 241, 118)"; // yellow
const TASKS_GREEN_NEAR = [200, 230, 201]; // clear / light
const TASKS_GREEN_FAR = [67, 140, 98]; // darker

const DOCS_BLUE_NEAR = [227, 240, 248]; // lightest (present / overdue)
const DOCS_BLUE_FAR = [95, 135, 166]; // darker far future
const DOCS_PRESENT = "rgb(227, 240, 248)";

/**
 * Tasks / Open view: red overdue, orange today, yellow ≤7d, then green
 * (near future clearer, far future darker).
 * @param {number | null} days
 * @returns {string | undefined} CSS background-color
 */
export function tasksDueBackground(days) {
  if (days == null) return undefined;
  if (days < 0) return TASKS_OVERDUE;
  if (days === 0) return TASKS_TODAY;
  if (days <= 7) return TASKS_WEEK;
  const t = clamp01((days - 7) / (FAR_HORIZON_DAYS - 7));
  return mixRgb(TASKS_GREEN_NEAR, TASKS_GREEN_FAR, t);
}

/**
 * Documents view: blue grade — lightest for present/overdue, darker far ahead.
 * @param {number | null} days
 * @returns {string | undefined} CSS background-color
 */
export function documentsDueBackground(days) {
  if (days == null) return undefined;
  if (days <= 0) return DOCS_PRESENT;
  const t = clamp01(days / FAR_HORIZON_DAYS);
  return mixRgb(DOCS_BLUE_NEAR, DOCS_BLUE_FAR, t);
}

/**
 * Row background for a list view key. Backlog and Graveyard stay unset (white).
 * Team / workflow kinds use CSS classes instead (see `kindRowClass`).
 * @param {string} viewKey
 * @param {unknown} dueDate
 * @param {Date} [today]
 * @returns {{ backgroundColor?: string }}
 */
export function dueDateRowStyle(viewKey, dueDate, today = new Date()) {
  const days = daysUntilDue(dueDate, today);
  let backgroundColor;
  if (viewKey === "tasks") backgroundColor = tasksDueBackground(days);
  else if (viewKey === "documents") backgroundColor = documentsDueBackground(days);
  return backgroundColor ? { backgroundColor } : {};
}

/**
 * Fixed row tone for non-work kinds (overrides due-date coloring).
 * @param {unknown} kind
 * @returns {string} extra class name, or ""
 */
export function kindRowClass(kind) {
  if (kind === "team") return "docs-row--team";
  if (kind === "workflow") return "docs-row--workflow";
  return "";
}

/**
 * List row class + style. Kind tones win over due-date pastels.
 * @param {string} viewKey
 * @param {{ kind?: unknown, due_date?: unknown }} doc
 * @param {Date} [today]
 * @returns {{ className: string, style: { backgroundColor?: string } }}
 */
export function docsRowPresentation(viewKey, doc, today = new Date()) {
  const kindClass = kindRowClass(doc?.kind);
  if (kindClass) {
    return { className: `docs-row ${kindClass}`, style: {} };
  }
  return {
    className: "docs-row",
    style: dueDateRowStyle(viewKey, doc?.due_date, today),
  };
}
