/**
 * Sidebar list views → GET /v1/pieces presets (atelier list filters).
 * Prefer gate filters over client-side predicates; avoid deprecated /v1/views/*.
 *
 * Atelier active ≈ status=Open&owner_set=true&due_date_set=true
 * Atelier backlog ≈ status=Open&owner_set=false (or owner=)
 */

/**
 * @typedef {object} ListView
 * @property {string} title
 * @property {string} description
 * @property {string} empty
 * @property {{ key: string, locked?: string, options?: string[] }} sub
 * @property {Record<string, string | boolean>} apiParams fixed query sent to the gate
 * @property {((doc: object) => boolean) | null} [predicate] client fallback only when the gate cannot express the view
 */

/** @type {Record<string, ListView>} */
export const LIST_VIEWS = {
  documents: {
    title: "Documents",
    description: "Closed and Authoritative",
    empty: "No documents.",
    sub: { key: "close_reason", locked: "Authoritative" },
    apiParams: { status: "Closed", close_reason: "Authoritative" },
    predicate: null,
  },
  graveyard: {
    title: "Graveyard",
    description: "Closed but not Authoritative",
    empty: "Graveyard is empty.",
    sub: {
      key: "close_reason",
      options: ["Success", "Abandoned", "Duplicated"],
    },
    // Gate close_reason is exact-match only; when no sub-filter, drop Authoritative client-side.
    apiParams: { status: "Closed" },
    predicate: (doc) => doc.close_reason !== "Authoritative",
  },
  tasks: {
    title: "Tasks",
    description: "Open with an owner and a due date",
    empty: "No tasks.",
    sub: {
      key: "event",
      options: ["create", "communicate", "unsatisfactory"],
    },
    apiParams: {
      status: "Open",
      owner_set: true,
      due_date_set: true,
    },
    predicate: null,
  },
  backlog: {
    title: "Backlog",
    description: "Open without an owner",
    empty: "Backlog is empty.",
    sub: {
      key: "event",
      options: ["create", "communicate", "unsatisfactory"],
    },
    apiParams: {
      status: "Open",
      owner_set: false,
    },
    predicate: null,
  },
};

/**
 * Merge view presets with UI filters into a GET /v1/pieces query.
 * View `apiParams` win for ownership/status pins; kind/team/beneficiary remain UI overlays.
 */
export function buildListPiecesParams(view, { sort, order, filters = {} } = {}) {
  const params = {
    sort: sort || "due_date",
    order: order === "desc" ? "desc" : "asc",
    ...view.apiParams,
  };

  for (const key of ["kind", "team", "beneficiary"]) {
    if (filters[key]) params[key] = filters[key];
  }

  // Owner text filter only when the view does not pin ownership.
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

  return params;
}
