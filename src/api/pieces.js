import { api } from "./client";
import { toQuery } from "../utils/piecesQuery";

const SORT_FIELDS = [
  "due_date",
  "team",
  "owner",
  "user",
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

export { SORT_FIELDS, toQuery };
