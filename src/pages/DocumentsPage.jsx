import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listDocs } from "../api/docs";
import { DocLink } from "../components/DocLink";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import {
  loadDocsListQuery,
  saveDocsListIds,
  saveDocsListQuery,
} from "../utils/docsListQuery";
import { shortTeamId } from "../utils/format";

const COLUMNS = [
  { key: "summary", label: "Summary", filter: "text", filterKey: "summary" },
  {
    key: "status",
    label: "Status",
    filter: "select",
    filterKey: "status",
    options: ["Open", "Closed"],
    sortable: true,
  },
  {
    key: "due_date",
    label: "Due Date",
    filter: "due_presence",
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

const API_FILTER_KEYS = ["kind", "status", "owner", "team", "user"];
const CLIENT_FILTER_KEYS = ["summary", "id", "due"];
const QUERY_KEYS = [
  "sort",
  "order",
  ...API_FILTER_KEYS,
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

  if (column.filter === "due_presence") {
    const withDate = value !== "none";
    return (
      <div className="due-slide" role="group" aria-label={`Filter ${column.label}`}>
        <button
          type="button"
          className={`due-slide-opt${withDate ? " is-active" : ""}`}
          aria-pressed={withDate}
          onClick={() => onChange("set")}
        >
          With
        </button>
        <button
          type="button"
          className={`due-slide-opt${withDate ? "" : " is-active"}`}
          aria-pressed={!withDate}
          onClick={() => onChange("none")}
        >
          Without
        </button>
      </div>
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

function hasDueDate(doc) {
  const value = doc?.due_date;
  return value !== undefined && value !== null && String(value).trim() !== "";
}

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [hydrated, setHydrated] = useState(false);

  useLayoutEffect(() => {
    if (!searchParams.toString()) {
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
    if (!hydrated) return;
    saveDocsListQuery(searchParams.toString());
  }, [hydrated, searchParams]);

  const sort = searchParams.get("sort") || "due_date";
  const order = searchParams.get("order") === "desc" ? "desc" : "asc";
  const filters = useMemo(() => {
    const next = {};
    for (const key of [...API_FILTER_KEYS, ...CLIENT_FILTER_KEYS]) {
      next[key] = searchParams.get(key) || "";
    }
    // Due presence is binary: with date (default) or without.
    next.due = next.due === "none" ? "none" : "set";
    return next;
  }, [searchParams]);

  const [docs, setDocs] = useState([]);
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
        const params = { sort, order };
        for (const key of API_FILTER_KEYS) {
          if (filters[key]) params[key] = filters[key];
        }
        const data = await listDocs(params);
        if (!cancelled) {
          setDocs(Array.isArray(data?.docs) ? data.docs : []);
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
  }, [hydrated, sort, order, filters.kind, filters.status, filters.owner, filters.team, filters.user]);

  const visibleDocs = useMemo(() => {
    const idNeedle = filters.id.trim().toLowerCase();
    const summaryNeedle = filters.summary.trim().toLowerCase();
    const dueMode = filters.due;
    return docs.filter((doc) => {
      if (idNeedle && !String(doc.id || "").toLowerCase().includes(idNeedle)) {
        return false;
      }
      if (
        summaryNeedle &&
        !summaryLine(doc).toLowerCase().includes(summaryNeedle)
      ) {
        return false;
      }
      if (dueMode === "set" && !hasDueDate(doc)) return false;
      if (dueMode === "none" && hasDueDate(doc)) return false;
      return true;
    });
  }, [docs, filters.id, filters.summary, filters.due]);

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
        <h2>Documents</h2>
        <p className="muted">
          Markdown work and teams from the atelier gate
          {tip ? ` · tip ${tip.slice(0, 8)}` : ""}.
        </p>
      </header>

      {error ? <p className="form-error">{error}</p> : null}

      <section className="panel">
        {loading ? <p className="muted">Loading…</p> : null}
        <div className="table-wrap">
          <table className="docs-table">
            <thead>
              <tr className="filter-row">
                {COLUMNS.map((col) => (
                  <th key={`filter-${col.key}`}>
                    <ColumnFilter
                      column={col}
                      value={filters[col.filterKey]}
                      onChange={(value) =>
                        patchParams({ [col.filterKey]: value })
                      }
                    />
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
                  <td>{doc.owner || "—"}</td>
                  <td>
                    {doc.team ? (
                      <DocLink id={doc.team} title={doc.team}>
                        {shortTeamId(doc.team)}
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
                    No documents.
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
