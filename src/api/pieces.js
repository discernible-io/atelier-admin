import { api } from "./client";
import { toQuery } from "../utils/piecesQuery";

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

/** Read one piece by id (GET /v1/pieces/:id). */
export async function getPiece(id) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(`/v1/pieces/${encodeURIComponent(id)}`);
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

export { SORT_FIELDS, toQuery };
