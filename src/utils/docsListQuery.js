const QUERY_PREFIX = "atelier-admin.listQuery.";
const CONTEXT_KEY = "atelier-admin.docsListContext";
const IDS_KEY = "atelier-admin.docsListIds";

function readSession(key) {
  try {
    return sessionStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function writeSession(key, value) {
  try {
    if (value) sessionStorage.setItem(key, value);
    else sessionStorage.removeItem(key);
  } catch {
    /* ignore quota / private mode */
  }
}

/** Read the stored query string for a list view (without leading `?`). */
export function loadDocsListQuery(viewKey = "documents") {
  return readSession(`${QUERY_PREFIX}${viewKey}`);
}

/** Persist a list view query so filters survive navigation. */
export function saveDocsListQuery(viewKey, search) {
  const value = String(search || "").replace(/^\?/, "");
  writeSession(`${QUERY_PREFIX}${viewKey}`, value);
}

/** Persist the visible list order and originating view for prev/next browsing. */
export function saveDocsListContext({ viewKey, path, title, query, ids } = {}) {
  const list = Array.isArray(ids) ? ids.map(String).filter(Boolean) : [];
  try {
    if (list.length) sessionStorage.setItem(IDS_KEY, JSON.stringify(list));
    else sessionStorage.removeItem(IDS_KEY);
    sessionStorage.setItem(
      CONTEXT_KEY,
      JSON.stringify({
        viewKey: viewKey || "documents",
        path: path || "/",
        title: title || "Documents",
        query: String(query || "").replace(/^\?/, ""),
      })
    );
  } catch {
    /* ignore quota / private mode */
  }
}

/** Ordered document ids from the last list view. */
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

function loadDocsListContext() {
  try {
    const raw = sessionStorage.getItem(CONTEXT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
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

/** Path back to the last list view with stored filters. */
export function docsListPath() {
  const ctx = loadDocsListContext();
  const path = ctx?.path || "/";
  const query = ctx?.query || loadDocsListQuery(ctx?.viewKey || "documents");
  return query ? `${path}?${query}` : path;
}

/** Title of the last list view, for breadcrumbs. */
export function docsListTitle() {
  return loadDocsListContext()?.title || "Documents";
}
