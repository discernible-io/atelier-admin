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

/** List documents with optional filter/sort (GET /v1/docs). */
export async function listDocs(params = {}) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(`/v1/docs${toQuery(params)}`);
}

/** Read one document by id (GET /v1/docs/:id). */
export async function getDoc(id) {
  if (!api.enabled) throw new Error("API not configured");
  return api.get(`/v1/docs/${encodeURIComponent(id)}`);
}

export { SORT_FIELDS };
