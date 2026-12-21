import { api } from "./client";
import { toQuery } from "../utils/piecesQuery";
import { listQueriesForView, mergePieceLists } from "../utils/listViews";

const SORT_FIELDS = [
  "due_date",
  "time",
  "team",
  "owner",
  "beneficiary",
  "status",
  "close_reason",
  "kind",
  "id",
  "rodit_id",
  "event",
  "approved_by",
];

export function isSortField(value) {
  return SORT_FIELDS.includes(value);
}

/** List pieces with optional filter/sort (GET /v1/pieces). */
export async function listPieces(params = {}) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(`/v1/pieces${toQuery(params)}`);
}

/** List a view, expanding graveyard into one request per close_reason. */
export async function listPiecesForView(view, params = {}) {
  const queries = listQueriesForView(view, params);
  if (queries.length === 1) return listPieces(queries[0]);
  const results = await Promise.all(queries.map((query) => listPieces(query)));
  return mergePieceLists(results, {
    sort: params.sort,
    order: params.order,
  });
}

/** Unique scope tags from scoped pieces (GET /v1/pieces?scope_set=true). */
export async function listScopeTags() {
  const data = await listPieces({ scope_set: true });
  const tags = new Set();
  for (const doc of data?.pieces || []) {
    const scope = String(doc?.scope || "").trim();
    if (scope) tags.add(scope);
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

/** Read one piece by id (GET /v1/pieces/:id). Pass `at` for a historical read. */
export async function getPiece(id, { at } = {}) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(
    `/v1/pieces/${encodeURIComponent(id)}${toQuery(at ? { at } : {})}`
  );
}

/** Git + frontmatter event history for a piece (GET /v1/pieces/:id/history). */
export async function getPieceHistory(id, { limit = 50, before } = {}) {
  if (!api.enabled) throw new Error("API not configured");
  const params = { limit };
  if (before) params.before = before;
  return api.get(
    `/v1/pieces/${encodeURIComponent(id)}/history${toQuery(params)}`
  );
}

/** Unified diff of a piece between two commits (GET /v1/pieces/:id/diff). */
export async function getPieceDiff(id, from, to) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(
    `/v1/pieces/${encodeURIComponent(id)}/diff${toQuery({ from, to })}`
  );
}

/** Filesign verification trail (GET /v1/pieces/:id/attestations). */
export async function getPieceAttestations(id, { limit = 50, before } = {}) {
  if (!api.enabled) throw new Error("API not configured");
  const params = { limit: Math.min(Number(limit) || 50, 200) };
  if (before) params.before = before;
  return api.get(
    `/v1/pieces/${encodeURIComponent(id)}/attestations${toQuery(params)}`
  );
}

export { SORT_FIELDS, toQuery };
