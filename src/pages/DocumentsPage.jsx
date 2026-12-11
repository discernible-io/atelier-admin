import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listPieces } from "../api/pieces";
import { DocLink } from "../components/DocLink";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import {
  loadDocsListQuery,
  saveDocsListIds,
  saveDocsListQuery,
} from "../utils/docsListQuery";
import { ownerLabel } from "../utils/format";

const COLUMNS = [
  { key: "summary", label: "Summary", filter: "text", filterKey: "summary" },
  {
    key: "status",
    label: "Status",
    sortable: true,
  },
  {
    key: "due_date",
    label: "Due Date",
    filter: "text",
    filterKey: "due",
    sortable: true,
  },
  { key: "owner", label: "Owner", filter: "text", filterKey: "owner", sortable: true },
  { key: "team", label: "Team", filter: "text", filterKey: "team", sortable: true },
  { key: "id", label: "Id", filter: "text", filterKey: "id" },
  { key: "user", label: "User", filter: "text", filterKey: "user", sortable: true },
  {
    key: "kind",
    label: "Kind",
    filter: "select",
    filterKey: "kind",
    options: ["work", "team", "workflow"],
  },
];

const API_FILTER_KEYS = ["kind", "owner", "team", "user"];
const SUB_FILTER_KEYS = ["close_reason", "event"];
const CLIENT_FILTER_KEYS = ["summary", "id", "due"];
const QUERY_KEYS = [
  "sort",
  "order",
  ...API_FILTER_KEYS,
  ...SUB_FILTER_KEYS,
  ...CLIENT_FILTER_KEYS,
];

function statusClass(status, closeReason) {
  if (status === "Open") return "status-Open";
  if (closeReason === "Completed" || closeReason === "Authoritative") {
    return "status-Closed-ok";
  }
  return "status-Closed";
}

function summaryLine(doc) {
  return (doc.summary || "").trim().split("\n")[0] || "—";
}

function SortHeader({ field, label, sort, order, onSort }) {
  const active = sort === field;
  const indicator = active ? (order === "desc" ? " ↓" : " ↑") : "";
  return (
    <button
      type="button"
      className={`sort-btn${active ? " is-active" : ""}`}
      onClick={() => onSort(field)}
    >
      {label}
      {indicator}
    </button>
  );
}

function hasDueDate(doc) {
  const value = doc?.due_date;
  return value !== undefined && value !== null && String(value).trim() !== "";
}

function hasOwner(doc) {
  return Boolean(String(doc?.owner || "").trim());
}

/**
 * Sidebar list views. `fixedStatus` pins the API status filter and `sub`
 * narrows it further: `locked` fixes the sub filter (rendered disabled),
 * otherwise `options` are offered in the Status column select — API param
 * `close_reason` for closed views, `event` (latest frontmatter event) for
 * open ones. `predicate` narrows results client-side on top of that.
 */
const VIEWS = {
  documents: {
    title: "Documents",
    description: "Closed and Authoritative",
    fixedStatus: "Closed",
    sub: { key: "close_reason", locked: "Authoritative" },
    predicate: null,
    empty: "No documents.",
  },
  graveyard: {
    title: "Graveyard",
    description: "Closed but not Authoritative",
    fixedStatus: "Closed",
    sub: {
      key: "close_reason",
      options: ["Completed", "Abandoned", "Duplicated"],
    },
    predicate: (doc) => doc.close_reason !== "Authoritative",
    empty: "Graveyard is empty.",
  },
  tasks: {
    title: "Tasks",
    description: "Open with an owner and a due date",
    fixedStatus: "Open",
    sub: {
      key: "event",
      options: ["create", "communicate", "unsatisfactory"],
    },
    predicate: (doc) => hasOwner(doc) && hasDueDate(doc),
    empty: "No tasks.",
  },
  backlog: {
    title: "Backlog",
    description: "Open without an owner",
    fixedStatus: "Open",
    sub: {
      key: "event",
      options: ["create", "communicate", "unsatisfactory"],
    },
    predicate: (doc) => !hasOwner(doc),
    empty: "Backlog is empty.",
  },
};

function optionLabel(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Status column select: locked to the view's fixed value, or a sub filter. */
function StatusFilter({ view, value, onChange }) {
  const sub = view.sub;
  if (sub.locked) {
    return (
      <select aria-label="Filter Status" value={sub.locked} disabled>
        <option value={sub.locked}>{sub.locked}</option>
      </select>
    );
  }
  return (
    <select
      aria-label="Filter Status"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    >
      <option value="">All</option>
      {sub.options.map((opt) => (
        <option key={opt} value={opt}>
          {optionLabel(opt)}
        </option>
      ))}
    </select>
  );
}

function ColumnFilter({ column, value, onChange }) {
  if (column.filter === "select") {
    return (
      <select
        aria-label={`Filter ${column.label}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">All</option>
        {column.options.map((opt) => (
          <option key={opt} value={opt}>
            {opt}
          </option>
        ))}
      </select>
    );
  }

  return (
    <input
      type="search"
      aria-label={`Filter ${column.label}`}
      placeholder="Filter…"
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function DocumentsPage({ view: viewKey = "documents" }) {
  const view = VIEWS[viewKey] || VIEWS.documents;
  const isListView = viewKey === "documents";
  const [searchParams, setSearchParams] = useSearchParams();
  const [hydrated, setHydrated] = useState(false);

  useLayoutEffect(() => {
    // Views start from a clean slate; only the Documents list restores filters.
    if (isListView && !searchParams.toString()) {
      const stored = loadDocsListQuery();
      if (stored) {
        setSearchParams(new URLSearchParams(stored), { replace: true });
      }
    }
    setHydrated(true);
    // Restore stored filters once on mount when the URL has none.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!hydrated || !isListView) return;
    saveDocsListQuery(searchParams.toString());
  }, [hydrated, isListView, searchParams]);

  const sort = searchParams.get("sort") || "due_date";
  const order = searchParams.get("order") === "desc" ? "desc" : "asc";
  const filters = useMemo(() => {
    const next = {};
    for (const key of [
      ...API_FILTER_KEYS,
      ...SUB_FILTER_KEYS,
      ...CLIENT_FILTER_KEYS,
    ]) {
      next[key] = searchParams.get(key) || "";
    }
    // Legacy values from the old With/Without toggle mean nothing as text.
    if (next.due === "set" || next.due === "none") next.due = "";
    return next;
  }, [searchParams]);

  const [pieces, setPieces] = useState([]);
  const [broken, setBroken] = useState([]);
  const [tip, setTip] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const params = { sort, order, status: view.fixedStatus };
        for (const key of API_FILTER_KEYS) {
          if (filters[key]) params[key] = filters[key];
        }
        const subValue = view.sub.locked || filters[view.sub.key];
        if (subValue) params[view.sub.key] = subValue;
        const data = await listPieces(params);
        if (!cancelled) {
          setPieces(Array.isArray(data?.pieces) ? data.pieces : []);
          setBroken(Array.isArray(data?.broken) ? data.broken : []);
          setTip(data?.tip || "");
        }
      } catch (err) {
        logError("Documents load failed", { message: err.message });
        if (!cancelled) setError(formatApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [hydrated, sort, order, view.fixedStatus, view.sub, filters.kind, filters.owner, filters.team, filters.user, filters.close_reason, filters.event]);

  const visibleDocs = useMemo(() => {
    const idNeedle = filters.id.trim().toLowerCase();
    const summaryNeedle = filters.summary.trim().toLowerCase();
    const dueNeedle = filters.due.trim().toLowerCase();
    return pieces.filter((doc) => {
      if (view.predicate && !view.predicate(doc)) return false;
      if (idNeedle && !String(doc.id || "").toLowerCase().includes(idNeedle)) {
        return false;
      }
      if (
        summaryNeedle &&
        !summaryLine(doc).toLowerCase().includes(summaryNeedle)
      ) {
        return false;
      }
      if (dueNeedle && !String(doc.due_date || "").toLowerCase().includes(dueNeedle)) {
        return false;
      }
      return true;
    });
  }, [pieces, view, filters.id, filters.summary, filters.due]);

  useEffect(() => {
    if (!hydrated || loading) return;
    saveDocsListIds(visibleDocs.map((doc) => doc.id));
  }, [hydrated, loading, visibleDocs]);

  function patchParams(next) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) {
      if (!QUERY_KEYS.includes(key)) continue;
      if (value === undefined || value === null || value === "") params.delete(key);
      else params.set(key, String(value));
    }
    setSearchParams(params, { replace: true });
  }

  function onSort(field) {
    if (sort === field) {
      patchParams({ sort: field, order: order === "asc" ? "desc" : "asc" });
      return;
    }
    patchParams({ sort: field, order: "asc" });
  }

  return (
    <div className="page">
      <header className="page-header">
        <h2>{view.title}</h2>
        <p className="muted">
          {view.description}
          {tip ? ` · tip ${tip.slice(0, 8)}` : ""}.
        </p>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {!loading && broken.length > 0 ? (
        <p className="form-error" role="status">
          {broken.length} broken piece{broken.length === 1 ? "" : "s"} on disk
          (unreadable by id — repair via git or break-glass).
        </p>
      ) : null}

      <section className="panel">
        {loading ? <p className="muted">Loading…</p> : null}
        <div className="table-wrap">
          <table className="docs-table">
            <thead>
              <tr className="filter-row">
                {COLUMNS.map((col) => (
                  <th key={`filter-${col.key}`}>
                    {col.key === "status" ? (
                      <StatusFilter
                        view={view}
                        value={filters[view.sub.key]}
                        onChange={(value) =>
                          patchParams({ [view.sub.key]: value })
                        }
                      />
                    ) : (
                      <ColumnFilter
                        column={col}
                        value={filters[col.filterKey]}
                        onChange={(value) =>
                          patchParams({ [col.filterKey]: value })
                        }
                      />
                    )}
                  </th>
                ))}
              </tr>
              <tr>
                {COLUMNS.map((col) => (
                  <th key={col.key}>
                    {col.sortable ? (
                      <SortHeader
                        field={col.key}
                        label={col.label}
                        sort={sort}
                        order={order}
                        onSort={onSort}
                      />
                    ) : (
                      col.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleDocs.map((doc) => (
                <tr key={doc.id}>
                  <td className="summary-cell">
                    <Link to={`/docs/${encodeURIComponent(doc.id)}`}>
                      {summaryLine(doc)}
                    </Link>
                  </td>
                  <td>
                    <span className={`badge ${statusClass(doc.status, doc.close_reason)}`}>
                      {doc.status}
                      {doc.close_reason ? ` / ${doc.close_reason}` : ""}
                    </span>
                  </td>
                  <td>{doc.due_date || "—"}</td>
                  <td>{ownerLabel(doc) || "—"}</td>
                  <td>
                    {doc.team ? (
                      <DocLink id={doc.team}>
                        {doc.team}
                      </DocLink>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td>
                    <DocLink id={doc.id}>
                      <code>{doc.id}</code>
                    </DocLink>
                  </td>
                  <td>{doc.user || "—"}</td>
                  <td>
                    <span className="badge">{doc.kind}</span>
                  </td>
                </tr>
              ))}
              {!loading && visibleDocs.length === 0 ? (
                <tr>
                  <td colSpan={COLUMNS.length} className="muted">
                    {view.empty}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
