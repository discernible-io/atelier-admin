/** Query keys where empty string is meaningful to the gate (exact match). */
export const ALLOW_EMPTY_QUERY_KEYS = new Set([
  "owner",
  "close_reason",
  "approved_by",
]);

/** Build `?…` for GET /v1/pieces (and similar) from a params object. */
export function toQuery(params = {}) {
  const qs = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (value === "" && !ALLOW_EMPTY_QUERY_KEYS.has(key)) continue;
    if (typeof value === "boolean") {
      qs.set(key, value ? "true" : "false");
      continue;
    }
    qs.set(key, String(value));
  }
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : "";
}
