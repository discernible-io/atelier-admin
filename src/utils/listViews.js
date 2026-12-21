/**
 * Sidebar list views → GET /v1/pieces presets (atelier list filters).
 * Prefer gate filters over client-side predicates; avoid deprecated /v1/views/*.
 *
 * Tasks ≈ kind=work&status=Open&owner_set=true&due_date_set=true&peer_card=false
 * Backlog ≈ status=Open&owner_set=false
 * Directory ≈ peer_card=true&status=Open
 * Teams ≈ kind=team
 */

/** Latest-event options that actually appear on Open pieces. */
export const OPEN_EVENT_OPTIONS = [
  "create",
  "patch",
  "claim",
  "handover",
  "unsatisfactory",
];

export const GRAVEYARD_CLOSE_REASONS = ["Success", "Abandoned", "Duplicated"];

/**
 * @typedef {object} ListView
 * @property {string} key
 * @property {string} path
 * @property {string} title
 * @property {string} description
 * @property {string} empty
 * @property {{ key: string, locked?: string, options?: string[] }} sub
 * @property {Record<string, string | boolean>} apiParams fixed query sent to the gate
 * @property {string[]} [closeReasons] when set and close_reason is unset, query each reason
 */

/** @type {Record<string, ListView>} */
export const LIST_VIEWS = {
  documents: {
    key: "documents",
    path: "/",
    title: "Documents",
    description: "Closed and Authoritative",
    empty: "No documents.",
    sub: { key: "close_reason", locked: "Authoritative" },
    apiParams: { status: "Closed", close_reason: "Authoritative" },
  },
  graveyard: {
    key: "graveyard",
    path: "/graveyard",
    title: "Graveyard",
    description: "Closed but not Authoritative",
    empty: "Graveyard is empty.",
    sub: {
      key: "close_reason",
      options: GRAVEYARD_CLOSE_REASONS,
    },
    apiParams: { status: "Closed" },
    closeReasons: GRAVEYARD_CLOSE_REASONS,
  },
  directory: {
    key: "directory",
    path: "/directory",
    title: "Directory",
    description: "Open peer-cards for atelier agents",
    empty: "No peer-cards.",
    sub: { key: "status", locked: "Open" },
    apiParams: { peer_card: true, status: "Open" },
  },
  tasks: {
    key: "tasks",
    path: "/tasks",
    title: "Tasks",
    description: "Open work with an owner and a due date",
    empty: "No tasks.",
    sub: {
      key: "event",
      options: OPEN_EVENT_OPTIONS,
    },
    apiParams: {
      kind: "work",
      status: "Open",
      owner_set: true,
      due_date_set: true,
      peer_card: false,
    },
  },
  backlog: {
    key: "backlog",
    path: "/backlog",
    title: "Backlog",
    description: "Open without an owner",
    empty: "Backlog is empty.",
    sub: {
      key: "event",
      options: OPEN_EVENT_OPTIONS,
    },
    apiParams: {
      status: "Open",
      owner_set: false,
    },
  },
  teams: {
    key: "teams",
    path: "/teams",
    title: "Teams",
    description: "Team pieces and membership rosters",
    empty: "No teams.",
    sub: {
      key: "status",
      options: ["Open", "Closed"],
    },
    apiParams: { kind: "team" },
  },
};

const GATE_FILTER_KEYS = [
  "kind",
  "team",
  "beneficiary",
  "q",
  "scope",
  "due_before",
  "due_after",
];

/**
 * Merge view presets with UI filters into a GET /v1/pieces query.
 * View `apiParams` win for ownership/status pins; kind/team/beneficiary/q/scope/due remain UI overlays.
 */
export function buildListPiecesParams(view, { sort, order, filters = {} } = {}) {
  const params = {
    sort: sort || "due_date",
    order: order === "desc" ? "desc" : "asc",
    ...view.apiParams,
  };

  for (const key of GATE_FILTER_KEYS) {
    if (filters[key]) params[key] = filters[key];
  }

  if (
    filters.owner &&
    params.owner_set === undefined &&
    params.owner === undefined
  ) {
    params.owner = filters.owner;
  }

  const subKey = view.sub?.key;
  const subValue = view.sub?.locked || (subKey ? filters[subKey] : "");
  if (subKey && subValue) params[subKey] = subValue;

  if (typeof params.q === "string") {
    params.q = params.q.slice(0, 200);
  }

  return params;
}

/** Expand a graveyard query into one request per close_reason when unset. */
export function listQueriesForView(view, params) {
  if (view.closeReasons?.length && !params.close_reason) {
    return view.closeReasons.map((close_reason) => ({
      ...params,
      close_reason,
    }));
  }
  return [params];
}

function sortValue(doc, field) {
  const value = doc?.[field];
  if (value == null) return "";
  return String(value);
}

/** Client merge for multi-query views; empty sort keys last in asc. */
export function mergePieceLists(lists, { sort = "due_date", order = "asc" } = {}) {
  const pieces = [];
  const seen = new Set();
  const broken = [];
  let tip = "";
  let total = 0;
  let truncated = false;

  for (const data of lists) {
    if (!tip && data?.tip) tip = data.tip;
    total += Number(data?.total) || 0;
    if (data?.truncated) truncated = true;
    if (Array.isArray(data?.broken)) broken.push(...data.broken);
    for (const doc of data?.pieces || []) {
      const id = String(doc?.id || "");
      if (!id || seen.has(id)) continue;
      seen.add(id);
      pieces.push(doc);
    }
  }

  const dir = order === "desc" ? -1 : 1;
  pieces.sort((a, b) => {
    const left = sortValue(a, sort);
    const right = sortValue(b, sort);
    if (!left && right) return 1;
    if (left && !right) return -1;
    if (left < right) return -1 * dir;
    if (left > right) return 1 * dir;
    return String(a.id).localeCompare(String(b.id));
  });

  return { tip, pieces, broken, total, truncated };
}

const ACTIONABLE_WARNING = /^(overdue_active|stale_claim)/;

/** Warnings worth showing on a list row (skip closed-edit noise). */
export function listRowWarnings(doc) {
  const warnings = Array.isArray(doc?.warnings) ? doc.warnings : [];
  return warnings.filter((warning) => ACTIONABLE_WARNING.test(String(warning)));
}
