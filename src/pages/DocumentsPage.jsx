import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listDocs } from "../api/docs";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";

const SORTABLE = [
  { key: "team", label: "Team" },
  { key: "due_date", label: "Due date" },
  { key: "owner", label: "Owner" },
  { key: "user", label: "User" },
  { key: "status", label: "Status" },
];

function statusClass(status, closeReason) {
  if (status === "Open") return "status-Open";
  if (closeReason === "Completed" || closeReason === "Authoritative") {
    return "status-Closed-ok";
  }
  return "status-Closed";
}

function SortHeader({ field, label, sort, order, onSort }) {
  const active = sort === field;
  const indicator = active ? (order === "desc" ? " ↓" : " ↑") : "";
  return (
    <th>
      <button
        type="button"
        className={`sort-btn${active ? " is-active" : ""}`}
        onClick={() => onSort(field)}
      >
        {label}
        {indicator}
      </button>
    </th>
  );
}

export function DocumentsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const sort = searchParams.get("sort") || "due_date";
  const order = searchParams.get("order") === "desc" ? "desc" : "asc";
  const kind = searchParams.get("kind") || "";
  const status = searchParams.get("status") || "";

  const [docs, setDocs] = useState([]);
  const [tip, setTip] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await listDocs({
          sort,
          order,
          kind: kind || undefined,
          status: status || undefined,
        });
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
  }, [sort, order, kind, status]);

  function patchParams(next) {
    const params = new URLSearchParams(searchParams);
    for (const [key, value] of Object.entries(next)) {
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

      <div className="toolbar">
        <label>
          Kind
          <select
            value={kind}
            onChange={(e) => patchParams({ kind: e.target.value })}
          >
            <option value="">All</option>
            <option value="work">work</option>
            <option value="team">team</option>
            <option value="workflow">workflow</option>
          </select>
        </label>
        <label>
          Status
          <select
            value={status}
            onChange={(e) => patchParams({ status: e.target.value })}
          >
            <option value="">All</option>
            <option value="Open">Open</option>
            <option value="Closed">Closed</option>
          </select>
        </label>
      </div>

      <section className="panel">
        {loading ? <p className="muted">Loading…</p> : null}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Id</th>
                <th>Kind</th>
                {SORTABLE.map((col) => (
                  <SortHeader
                    key={col.key}
                    field={col.key}
                    label={col.label}
                    sort={sort}
                    order={order}
                    onSort={onSort}
                  />
                ))}
                <th>Summary</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((doc) => (
                <tr key={doc.id}>
                  <td>
                    <Link to={`/docs/${encodeURIComponent(doc.id)}`}>
                      <code>{doc.id}</code>
                    </Link>
                  </td>
                  <td>
                    <span className="badge">{doc.kind}</span>
                  </td>
                  <td>{doc.team || "—"}</td>
                  <td>{doc.due_date || "—"}</td>
                  <td>{doc.owner || "—"}</td>
                  <td>{doc.user || "—"}</td>
                  <td>
                    <span className={`badge ${statusClass(doc.status, doc.close_reason)}`}>
                      {doc.status}
                      {doc.close_reason ? ` / ${doc.close_reason}` : ""}
                    </span>
                  </td>
                  <td className="summary-cell">
                    {(doc.summary || "").trim().split("\n")[0] || "—"}
                  </td>
                </tr>
              ))}
              {!loading && docs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="muted">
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
