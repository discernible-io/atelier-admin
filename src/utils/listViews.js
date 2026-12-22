/**
 * Sidebar list views → GET /v1/pieces presets (atelier list filters).
 * Prefer gate filters over client-side predicates; avoid deprecated /v1/views/*.
 *
 * Atelier active ≈ status=Open&owner_set=true&due_date_set=true&peer_card=false
 * Atelier backlog ≈ status=Open&owner_set=false (or owner=)
 * Directory ≈ peer_card=true&status=Open (atelier 1.9.6+)
 * Teams ≈ kind=team
 * Tasks never includes Directory peer-cards (mutual exclusion).
 */

import { gateListOrder, gateListSort } from "./docsListSort.js";
import { isPeerCard } from "./peerCard.js";

/**
 * @typedef {object} ListView
 * @property {string} title
 * @property {string} description
 * @property {string} empty
 * @property {{ key: string, locked?: string, options?: string[] }} sub
 * @property {Record<string, string | boolean>} apiParams fixed query sent to the gate
 * @property {((doc: object) => boolean) | null} [predicate] client fallback only when the gate cannot express the view
 * @property {boolean} [predicateAlways] when true, always apply predicate (ignore sub-filter short-circuit)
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
  directory: {
    title: "Directory",
    description: "Open peer-cards for atelier agents",
    empty: "No peer-cards.",
    sub: { key: "status", locked: "Open" },
    // 1.9.6+: gate filter. Client predicate guards older gates that ignore peer_card.
    apiParams: { peer_card: true, status: "Open" },
    predicate: isPeerCard,
    predicateAlways: true,
  },
  tasks: {
    title: "Tasks",
    description: "Open with an owner and a due date",
    empty: "No tasks.",
    sub: {
      key: "event",
      options: ["create", "communicate", "unsatisfactory"],
    },
    // peer_card=false keeps Directory rows out of Tasks (1.9.6+).
    // Client predicate guards older gates that ignore peer_card.
    apiParams: {
      status: "Open",
      owner_set: true,
      due_date_set: true,
      peer_card: false,
    },
    predicate: (doc) => !isPeerCard(doc),
    predicateAlways: true,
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
  teams: {
    title: "Teams",
    description: "Team pieces and membership rosters",
    empty: "No teams.",
    sub: {
      key: "status",
      options: ["Open", "Closed"],
    },
    apiParams: { kind: "team" },
    predicate: null,
  },
};

/**
 * Merge view presets with UI filters into a GET /v1/pieces query.
 * View `apiParams` win for ownership/status pins; kind/team/beneficiary remain UI overlays.
 */
export function buildListPiecesParams(view, { sort, order, filters = {} } = {}) {
  const params = {
    sort: gateListSort(sort),
    order: gateListOrder(sort, order),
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
