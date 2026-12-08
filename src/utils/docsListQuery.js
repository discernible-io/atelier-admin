const STORAGE_KEY = "atelier-admin.docsListQuery";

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

/** Path back to the Documents list with stored filters. */
export function docsListPath() {
  const query = loadDocsListQuery();
  return query ? `/?${query}` : "/";
}
