/**
 * Summary is shown on every list row, but GET /v1/pieces cannot sort by it.
 * Keep that order on the client; other columns still use the gate sort.
 */

export const CLIENT_LIST_SORT_FIELDS = ["summary"];

/** First line of a piece summary, matching the list cell. */
export function summarySortKey(doc) {
  return String(doc?.summary || "")
    .trim()
    .split("\n")[0] || "";
}

export function isClientListSort(sort) {
  return CLIENT_LIST_SORT_FIELDS.includes(sort);
}

/** Gate `sort` value. Client-only fields fall back to the list default. */
export function gateListSort(sort) {
  if (!sort || isClientListSort(sort)) return "due_date";
  return sort;
}

/** Gate `order` value. Client-only sorts keep a stable fetch direction. */
export function gateListOrder(sort, order) {
  if (isClientListSort(sort)) return "asc";
  return order === "desc" ? "desc" : "asc";
}

/**
 * Alphabetical summary order. Empty summaries stay last in both directions
 * so untitled rows do not jump to the top when reversing.
 */
export function sortPiecesBySummary(pieces, order = "asc") {
  const descending = order === "desc";
  const rows = Array.isArray(pieces) ? [...pieces] : [];
  rows.sort((a, b) => {
    const left = summarySortKey(a);
    const right = summarySortKey(b);
    if (!left && !right) return 0;
    if (!left) return 1;
    if (!right) return -1;
    const cmp = left.localeCompare(right, undefined, {
      numeric: true,
      sensitivity: "base",
    });
    return descending ? -cmp : cmp;
  });
  return rows;
}
