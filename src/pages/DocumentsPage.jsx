import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listPiecesForView, listScopeTags } from "../api/pieces";
import { DocLink } from "../components/DocLink";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import {
  loadDocsListQuery,
  saveDocsListContext,
  saveDocsListQuery,
} from "../utils/docsListQuery";
import { docsRowPresentation } from "../utils/dueDateTone";
import { beneficiaryOf, ownerLabel } from "../utils/format";
import {
  LIST_VIEWS,
  buildListPiecesParams,
  listRowWarnings,
} from "../utils/listViews";
import { todayIsoDate } from "../utils/today";

const SUMMARY_WIDTH_KEY = "atelier-admin.summaryColWidth";
const DEFAULT_SUMMARY_PX = 352; // ~22rem
const MIN_SUMMARY_PX = 128;
const MAX_SUMMARY_PX = 640;
const SEARCH_DEBOUNCE_MS = 250;

function loadSummaryWidth() {
  try {
    const n = Number(localStorage.getItem(SUMMARY_WIDTH_KEY));
    if (Number.isFinite(n) && n >= MIN_SUMMARY_PX && n <= MAX_SUMMARY_PX) {
      return Math.round(n);
    }
  } catch {
    /* ignore quota / private mode */
  }
  return DEFAULT_SUMMARY_PX;
}

function saveSummaryWidth(px) {
  try {
    localStorage.setItem(SUMMARY_WIDTH_KEY, String(Math.round(px)));
  } catch {
    /* ignore quota / private mode */
  }
}

function clampSummaryWidth(px) {
  return Math.min(MAX_SUMMARY_PX, Math.max(MIN_SUMMARY_PX, Math.round(px)));
}

const COLUMNS = [
  { key: "summary", label: "Summary", filter: "text", filterKey: "q" },
  {
    key: "status",
    label: "Status",
    sortable: true,
  },
  {
    key: "due_date",
    label: "Due Date",
    sortable: true,
  },
  { key: "owner", label: "Owner", filter: "text", filterKey: "owner", sortable: true },
  { key: "team", label: "Team", filter: "text", filterKey: "team", sortable: true },
  { key: "id", label: "Id", filter: "text", filterKey: "id" },
  {
    key: "beneficiary",
    label: "Beneficiary",
    filter: "text",
    filterKey: "beneficiary",
    sortable: true,
  },
  { key: "scope", label: "Scope", filter: "select", filterKey: "scope" },
  {
    key: "kind",
    label: "Kind",
    filter: "select",
    filterKey: "kind",
    options: ["work", "team", "workflow"],
  },
];

const API_FILTER_KEYS = [
  "kind",
  "owner",
  "team",
  "beneficiary",
  "q",
  "scope",
  "due_before",
  "due_after",
];
const SUB_FILTER_KEYS = ["close_reason", "event", "status"];
const CLIENT_FILTER_KEYS = ["id"];
const QUERY_KEYS = [
  "sort",
  "order",
  ...API_FILTER_KEYS,
  ...SUB_FILTER_KEYS,
  ...CLIENT_FILTER_KEYS,
];

function statusClass(status, closeReason) {
  if (status === "Open") return "status-Open";
  if (closeReason === "Success" || closeReason === "Authoritative") {
    return "status-Closed-success";
  }
  if (closeReason === "Abandoned") return "status-Closed-abandoned";
  if (closeReason === "Duplicated") return "status-Closed-duplicated";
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

function optionLabel(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value;
}

/** Status column select: Open/Closed, or a close-reason sub filter. */
function StatusFilter({ view, value, onChange }) {
  const sub = view.sub;
  const locked =
    sub.locked || (sub.key === "event" ? view.apiParams.status || "Open" : "");
  if (locked) {
    return (
      <select aria-label="Filter Status" value={locked} disabled>
        <option value={locked}>{locked}</option>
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

function EventFilter({ options, value, onChange }) {
  return (
    <label>
      Last event
      <select
        aria-label="Filter last event"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">All</option>
        {options.map((opt) => (
          <option key={opt} value={opt}>
            {optionLabel(opt)}
          </option>
        ))}
      </select>
    </label>
  );
}

function ColumnFilter({ column, value, onChange, scopeOptions }) {
  if (column.filter === "select") {
    const options = column.key === "scope" ? scopeOptions : column.options;
    return (
      <select
        aria-label={`Filter ${column.label}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">All</option>
        {options.map((opt) => (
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
      placeholder={column.key === "summary" ? "Search…" : "Filter…"}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

export function DocumentsPage({ view: viewKey = "documents" }) {
  const view = LIST_VIEWS[viewKey] || LIST_VIEWS.documents;
  const [searchParams, setSearchParams] = useSearchParams();
  const [hydrated, setHydrated] = useState(false);

  useLayoutEffect(() => {
    if (!searchParams.toString()) {
      const stored = loadDocsListQuery(view.key);
      if (stored) {
        setSearchParams(new URLSearchParams(stored), { replace: true });
      }
    }
    setHydrated(true);
    // Restore stored filters once on mount when the URL has none.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.key]);

  useEffect(() => {
    if (!hydrated) return;
    saveDocsListQuery(view.key, searchParams.toString());
  }, [hydrated, view.key, searchParams]);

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
    return next;
  }, [searchParams]);

  const [qDraft, setQDraft] = useState(filters.q);
  const [pieces, setPieces] = useState([]);
  const [broken, setBroken] = useState([]);
  const [tip, setTip] = useState("");
  const [total, setTotal] = useState(0);
  const [truncated, setTruncated] = useState(false);
  const [scopeOptions, setScopeOptions] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [summaryWidth, setSummaryWidth] = useState(loadSummaryWidth);
  const [resizingSummary, setResizingSummary] = useState(false);
  const summaryDragRef = useRef(null);

  useEffect(() => {
    setQDraft(filters.q);
  }, [filters.q]);

  useEffect(() => {
    const handle = setTimeout(() => {
      if (qDraft === filters.q) return;
      patchParams({ q: qDraft });
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(handle);
    // patchParams closes over searchParams; debounce only on draft text.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qDraft]);

  useEffect(() => {
    return () => {
      document.body.classList.remove("is-resizing-col");
    };
  }, []);

  const endSummaryDrag = useCallback(() => {
    if (!summaryDragRef.current) return;
    const { width } = summaryDragRef.current;
    summaryDragRef.current = null;
    setResizingSummary(false);
    saveSummaryWidth(width);
    document.body.classList.remove("is-resizing-col");
  }, []);

  const onSummaryResizePointerDown = useCallback(
    (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      summaryDragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startWidth: summaryWidth,
        width: summaryWidth,
      };
      setResizingSummary(true);
      document.body.classList.add("is-resizing-col");
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [summaryWidth]
  );

  const onSummaryResizePointerMove = useCallback((event) => {
    const drag = summaryDragRef.current;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const next = clampSummaryWidth(drag.startWidth + (event.clientX - drag.startX));
    drag.width = next;
    setSummaryWidth(next);
  }, []);

  const onSummaryResizePointerUp = useCallback(
    (event) => {
      const drag = summaryDragRef.current;
      if (!drag || event.pointerId !== drag.pointerId) return;
      endSummaryDrag();
    },
    [endSummaryDrag]
  );

  const onSummaryResizeDoubleClick = useCallback(() => {
    const next = clampSummaryWidth(DEFAULT_SUMMARY_PX);
    setSummaryWidth(next);
    saveSummaryWidth(next);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const tags = await listScopeTags();
        if (!cancelled) setScopeOptions(tags);
      } catch (err) {
        logError("Scope tags load failed", { message: err.message });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const params = buildListPiecesParams(view, { sort, order, filters });
        const data = await listPiecesForView(view, params);
        if (!cancelled) {
          setPieces(Array.isArray(data?.pieces) ? data.pieces : []);
          setBroken(Array.isArray(data?.broken) ? data.broken : []);
          setTip(data?.tip || "");
          setTotal(Number(data?.total) || 0);
          setTruncated(Boolean(data?.truncated));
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
  }, [
    hydrated,
    sort,
    order,
    view,
    filters.kind,
    filters.owner,
    filters.team,
    filters.beneficiary,
    filters.close_reason,
    filters.event,
    filters.status,
    filters.q,
    filters.scope,
    filters.due_before,
    filters.due_after,
  ]);

  const visibleDocs = useMemo(() => {
    const idNeedle = filters.id.trim().toLowerCase();
    if (!idNeedle) return pieces;
    return pieces.filter((doc) =>
      String(doc.id || "").toLowerCase().includes(idNeedle)
    );
  }, [pieces, filters.id]);

  useEffect(() => {
    if (!hydrated || loading) return;
    saveDocsListContext({
      viewKey: view.key,
      path: view.path,
      title: view.title,
      query: searchParams.toString(),
      ids: visibleDocs.map((doc) => doc.id),
    });
  }, [hydrated, loading, visibleDocs, view, searchParams]);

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

  const overdue = filters.due_before === todayIsoDate() && !filters.due_after;

  return (
    <div className="page">
      <header className="page-header">
        <h2>{view.title}</h2>
        <p className="muted">
          {view.description}
          {tip ? ` · tip ${tip.slice(0, 8)}` : ""}
          {` · ${visibleDocs.length} shown`}
          {total ? ` / ${total}` : ""}
          {truncated ? " · truncated" : ""}.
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
        <div className="toolbar list-toolbar">
          <label>
            Due after
            <input
              type="date"
              value={filters.due_after}
              onChange={(e) => patchParams({ due_after: e.target.value })}
            />
          </label>
          <label>
            Due before
            <input
              type="date"
              value={filters.due_before}
              onChange={(e) => patchParams({ due_before: e.target.value })}
            />
          </label>
          <button
            type="button"
            className={`btn btn-ghost${overdue ? " is-active" : ""}`}
            onClick={() =>
              patchParams(
                overdue
                  ? { due_before: "", due_after: "" }
                  : { due_before: todayIsoDate(), due_after: "" }
              )
            }
          >
            Overdue
          </button>
          {view.sub.key === "event" ? (
            <EventFilter
              options={view.sub.options}
              value={filters.event}
              onChange={(value) => patchParams({ event: value })}
            />
          ) : null}
        </div>
        {loading ? <p className="muted">Loading…</p> : null}
        <div className="table-wrap">
          <table
            className={`docs-table${resizingSummary ? " is-resizing-summary" : ""}`}
            style={{ "--summary-col-w": `${summaryWidth}px` }}
          >
            <colgroup>
              {COLUMNS.map((col) => (
                <col
                  key={col.key}
                  className={col.key === "summary" ? "summary-col" : undefined}
                  style={
                    col.key === "summary"
                      ? { width: summaryWidth, maxWidth: summaryWidth }
                      : undefined
                  }
                />
              ))}
            </colgroup>
            <thead>
              <tr className="filter-row">
                {COLUMNS.map((col) => (
                  <th
                    key={`filter-${col.key}`}
                    className={col.key === "summary" ? "summary-col-head" : undefined}
                  >
                    {col.key === "status" ? (
                      <StatusFilter
                        view={view}
                        value={
                          view.sub.key === "event"
                            ? view.apiParams.status || "Open"
                            : filters[view.sub.key]
                        }
                        onChange={(value) =>
                          patchParams({ [view.sub.key]: value })
                        }
                      />
                    ) : col.filter ? (
                      <ColumnFilter
                        column={col}
                        value={col.key === "summary" ? qDraft : filters[col.filterKey]}
                        scopeOptions={scopeOptions}
                        onChange={(value) => {
                          if (col.key === "summary") setQDraft(value);
                          else patchParams({ [col.filterKey]: value });
                        }}
                      />
                    ) : null}
                  </th>
                ))}
              </tr>
              <tr>
                {COLUMNS.map((col) => (
                  <th
                    key={col.key}
                    className={col.key === "summary" ? "summary-col-head" : undefined}
                  >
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
                    {col.key === "summary" ? (
                      <div
                        className="col-resizer"
                        role="separator"
                        aria-orientation="vertical"
                        aria-label="Resize Summary column"
                        aria-valuemin={MIN_SUMMARY_PX}
                        aria-valuemax={MAX_SUMMARY_PX}
                        aria-valuenow={summaryWidth}
                        tabIndex={0}
                        onPointerDown={onSummaryResizePointerDown}
                        onPointerMove={onSummaryResizePointerMove}
                        onPointerUp={onSummaryResizePointerUp}
                        onPointerCancel={onSummaryResizePointerUp}
                        onDoubleClick={onSummaryResizeDoubleClick}
                        onKeyDown={(event) => {
                          const step = event.shiftKey ? 32 : 16;
                          if (event.key === "ArrowLeft") {
                            event.preventDefault();
                            setSummaryWidth((w) => {
                              const next = clampSummaryWidth(w - step);
                              saveSummaryWidth(next);
                              return next;
                            });
                          } else if (event.key === "ArrowRight") {
                            event.preventDefault();
                            setSummaryWidth((w) => {
                              const next = clampSummaryWidth(w + step);
                              saveSummaryWidth(next);
                              return next;
                            });
                          } else if (event.key === "Home") {
                            event.preventDefault();
                            const next = clampSummaryWidth(MIN_SUMMARY_PX);
                            setSummaryWidth(next);
                            saveSummaryWidth(next);
                          } else if (event.key === "End") {
                            event.preventDefault();
                            const next = clampSummaryWidth(MAX_SUMMARY_PX);
                            setSummaryWidth(next);
                            saveSummaryWidth(next);
                          }
                        }}
                      />
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visibleDocs.map((doc) => {
                const row = docsRowPresentation(viewKey, doc);
                const warnings = listRowWarnings(doc);
                return (
                <tr
                  key={doc.id}
                  className={row.className}
                  style={row.style}
                >
                  <td className="summary-cell">
                    <Link to={`/docs/${encodeURIComponent(doc.id)}`}>
                      {summaryLine(doc)}
                    </Link>
                    {warnings.length ? (
                      <div className="row-flags">
                        {warnings.map((warning) => (
                          <span key={String(warning)} className="badge badge-warn">
                            {String(warning)}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </td>
                  <td>
                    <span className={`badge ${statusClass(doc.status, doc.close_reason)}`}>
                      {doc.status}
                      {doc.close_reason ? ` / ${doc.close_reason}` : ""}
                    </span>
                  </td>
                  <td>
                    {doc.due_date || "—"}
                    {doc.time ? <div className="muted">{doc.time}</div> : null}
                  </td>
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
                  <td>{beneficiaryOf(doc) || "—"}</td>
                  <td>{doc.scope || "—"}</td>
                  <td>
                    <span className="badge">{doc.kind}</span>
                  </td>
                </tr>
                );
              })}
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
