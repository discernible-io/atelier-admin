const STORAGE_KEY = "atelier-admin.docsListQuery";
const IDS_KEY = "atelier-admin.docsListIds";

/** Read the last Documents list query string (without leading `?`). */
export function loadDocsListQuery() {
  try {
    return sessionStorage.getItem(STORAGE_KEY) || "";
  } catch {
    return "";
  }
}

/** Persist the Documents list query string so filters survive navigation. */
export function saveDocsListQuery(search) {
  try {
    const value = String(search || "").replace(/^\?/, "");
    if (value) sessionStorage.setItem(STORAGE_KEY, value);
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

/** Persist the visible list order for prev/next browsing on a document. */
export function saveDocsListIds(ids) {
  try {
    const list = Array.isArray(ids) ? ids.map(String).filter(Boolean) : [];
    if (list.length) sessionStorage.setItem(IDS_KEY, JSON.stringify(list));
    else sessionStorage.removeItem(IDS_KEY);
  } catch {
    /* ignore quota / private mode */
  }
}

/** Ordered document ids from the last Documents list view. */
export function loadDocsListIds() {
  try {
    const raw = sessionStorage.getItem(IDS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

/** Neighbors of `id` in the stored list order (null when missing / edge). */
export function docsListNeighbors(id) {
  const ids = loadDocsListIds();
  const index = ids.indexOf(String(id));
  if (index < 0) {
    return { index: -1, total: ids.length, prevId: null, nextId: null };
  }
  return {
    index,
    total: ids.length,
    prevId: index > 0 ? ids[index - 1] : null,
    nextId: index < ids.length - 1 ? ids[index + 1] : null,
  };
}

/** Path back to the Documents list with stored filters. */
export function docsListPath() {
  const query = loadDocsListQuery();
  return query ? `/?${query}` : "/";
}
