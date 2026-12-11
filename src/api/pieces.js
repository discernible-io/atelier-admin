import { api } from "./client";

const SORT_FIELDS = [
  "due_date",
  "team",
  "owner",
  "user",
  "status",
  "close_reason",
  "kind",
  "id",
];

export function isSortField(value) {
  return SORT_FIELDS.includes(value);
}

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    qs.set(key, String(value));
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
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

export { SORT_FIELDS };
