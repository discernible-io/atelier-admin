import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { getPieceDiff, getPieceHistory } from "../api/pieces";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import { diffStats, extractDiffText, parseUnifiedDiff } from "../utils/diff";
import { docsListPath } from "../utils/docsListQuery";

const PAGE_LIMIT = 50;

function shortSha(sha) {
  return String(sha || "").slice(0, 7);
}

function atLabel(at) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return String(at || "—");
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

/** "event:abandon" → "abandon"; commit types render without the event prefix. */
function typeLabel(type) {
  return String(type || "").replace(/^event:/, "");
}

function typeBadgeClass(type) {
  const value = String(type || "");
  if (value.startsWith("event:")) return "history-type-event";
  return `history-type-${typeLabel(value)}`;
}

export function DocumentHistoryPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [rows, setRows] = useState([]);
  const [nextBefore, setNextBefore] = useState("");
  const [piecePath, setPiecePath] = useState("");
  const [tip, setTip] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");

  const [hunks, setHunks] = useState(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [diffError, setDiffError] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getPieceHistory(id, { limit: PAGE_LIMIT });
        if (cancelled) return;
        setRows(Array.isArray(data?.commits) ? data.commits : []);
        setNextBefore(data?.next_before || "");
        setPiecePath(data?.path || "");
        setTip(data?.tip || "");
      } catch (err) {
        logError("History load failed", { message: err.message, id });
        if (!cancelled) setError(formatApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  async function loadOlder() {
    if (!nextBefore || loadingMore) return;
    setLoadingMore(true);
    try {
      const data = await getPieceHistory(id, {
        limit: PAGE_LIMIT,
        before: nextBefore,
      });
      const commits = Array.isArray(data?.commits) ? data.commits : [];
      setRows((prev) => {
        const seen = new Set(prev.map((row) => row.sha));
        return [...prev, ...commits.filter((row) => !seen.has(row.sha))];
      });
      setNextBefore(data?.next_before || "");
    } catch (err) {
      logError("History page load failed", { message: err.message, id });
      setError(formatApiError(err));
    } finally {
      setLoadingMore(false);
    }
  }

  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";

  const fromRow = useMemo(
    () => rows.find((row) => row.sha === from) || null,
    [rows, from]
  );
  const toRow = useMemo(
    () => rows.find((row) => row.sha === to) || null,
    [rows, to]
  );

  // Default pair once the first page arrives: newest revision vs its parent.
  useEffect(() => {
    if (loading || !rows.length || from || to) return;
    const params = new URLSearchParams(searchParams);
    params.set("to", rows[0].sha);
    if (rows[1]) params.set("from", rows[1].sha);
    setSearchParams(params, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading, rows]);

  function selectPair(nextFrom, nextTo) {
    const params = new URLSearchParams(searchParams);
    if (nextFrom) params.set("from", nextFrom);
    else params.delete("from");
    if (nextTo) params.set("to", nextTo);
    else params.delete("to");
    setSearchParams(params, { replace: true });
  }

  /** Rows are ordered newest → oldest; the parent of row i is row i + 1. */
  const toIndex = rows.findIndex((row) => row.sha === to);
  const olderRow = toIndex >= 0 ? rows[toIndex + 1] || null : null;
  const newerRow = toIndex > 0 ? rows[toIndex - 1] || null : null;

  function stepTo(row) {
    if (!row) return;
    const index = rows.findIndex((r) => r.sha === row.sha);
    const parent = rows[index + 1] || null;
    selectPair(parent ? parent.sha : "", row.sha);
  }

  function stepHref(row) {
    if (!row) return "#";
    const index = rows.findIndex((r) => r.sha === row.sha);
    const parent = rows[index + 1] || null;
    const params = new URLSearchParams();
    if (parent) params.set("from", parent.sha);
    params.set("to", row.sha);
    return `/docs/${encodeURIComponent(id)}/history?${params.toString()}`;
  }

  useEffect(() => {
    function onKeyDown(event) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft" && olderRow) {
        event.preventDefault();
        stepTo(olderRow);
      } else if (event.key === "ArrowRight" && newerRow) {
        event.preventDefault();
        stepTo(newerRow);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, from, to]);

  useEffect(() => {
    if (!from || !to) {
      setHunks(null);
      setDiffError("");
      return;
    }
    let cancelled = false;
    (async () => {
      setLoadingDiff(true);
      setDiffError("");
      try {
        const data = await getPieceDiff(id, from, to);
        if (!cancelled) setHunks(parseUnifiedDiff(extractDiffText(data)));
      } catch (err) {
        logError("Diff load failed", { message: err.message, id });
        if (!cancelled) {
          setHunks(null);
          setDiffError(
            err.status === 404
              ? "No content change between these revisions."
              : formatApiError(err)
          );
        }
      } finally {
        if (!cancelled) setLoadingDiff(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, from, to]);

  const stats = hunks ? diffStats(hunks) : null;

  return (
    <div className="page">
      <header className="page-header doc-header">
        <div>
          <p className="crumb">
            <Link to={docsListPath()}>Documents</Link>
            <span className="muted"> / </span>
            <Link to={`/docs/${encodeURIComponent(id)}`}>{id}</Link>
            {toIndex >= 0 ? (
              <span className="muted">
                {" "}
                · {toIndex + 1} / {rows.length}
              </span>
            ) : null}
          </p>
          <h2>History</h2>
          <p className="muted">
            Timeline and diff
            {piecePath ? ` · ${piecePath}` : ""}
            {tip ? ` · tip ${tip.slice(0, 8)}` : ""}.
          </p>
        </div>
        <div className="btn-row">
          <Link
            className={`btn btn-ghost${olderRow ? "" : " is-disabled"}`}
            to={olderRow ? stepHref(olderRow) : "#"}
            aria-disabled={!olderRow}
            onClick={(e) => {
              if (!olderRow) e.preventDefault();
            }}
            title="Older revision (←)"
          >
            ← Older
          </Link>
          <Link
            className={`btn btn-ghost${newerRow ? "" : " is-disabled"}`}
            to={newerRow ? stepHref(newerRow) : "#"}
            aria-disabled={!newerRow}
            onClick={(e) => {
              if (!newerRow) e.preventDefault();
            }}
            title="Newer revision (→)"
          >
            Newer →
          </Link>
          <Link
            className="btn btn-ghost"
            to={`/docs/${encodeURIComponent(id)}`}
          >
            Back to piece
          </Link>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      {!loading && rows.length ? (
        <>
          <section className="panel history-panel">
            <div className="history-head">
              <h3>Timeline</h3>
              <p className="muted history-hint">
                click a row to compare it with its parent · “base” picks the
                older side
              </p>
            </div>
            <ol className="history-rail">
              {rows.map((row) => (
                <li
                  key={row.sha}
                  className={`history-row${row.sha === to ? " is-to" : ""}${
                    row.sha === from ? " is-from" : ""
                  }`}
                >
                  <div className="history-row-line">
                    <Link
                      to={stepHref(row)}
                      title={`Compare with parent — ${row.message || "no message"}`}
                    >
                      <span className="history-dot" aria-hidden="true" />
                      <span className="history-when">{atLabel(row.at)}</span>
                      <span className={`badge ${typeBadgeClass(row.type)}`}>
                        {typeLabel(row.type)}
                      </span>
                      <span className="history-actor">{row.actor || "—"}</span>
                      {row.close_reason ? (
                        <span className="muted">close: {row.close_reason}</span>
                      ) : null}
                      {Array.isArray(row.changed_fields) &&
                      row.changed_fields.length ? (
                        <span className="history-fields">
                          {row.changed_fields.map((field) => (
                            <code key={field}>{field}</code>
                          ))}
                        </span>
                      ) : null}
                      <code className="history-sha">{shortSha(row.sha)}</code>
                    </Link>
                    <button
                      type="button"
                      className={`history-base${row.sha === from ? " is-set" : ""}`}
                      aria-pressed={row.sha === from}
                      title={
                        row.sha === from
                          ? "Clear base — back to parent diff"
                          : "Diff from this revision"
                      }
                      onClick={() => {
                        if (row.sha === from) {
                          // Toggle off: back to the parent-of-To default.
                          const parent = toRow
                            ? rows[rows.findIndex((r) => r.sha === to) + 1]
                            : null;
                          selectPair(parent ? parent.sha : "", to);
                        } else {
                          selectPair(row.sha, to || rows[0].sha);
                        }
                      }}
                    >
                      base
                    </button>
                  </div>
                </li>
              ))}
            </ol>
            {nextBefore ? (
              <button
                type="button"
                className="btn btn-ghost history-older"
                onClick={loadOlder}
                disabled={loadingMore}
              >
                {loadingMore ? "Loading…" : "Load older"}
              </button>
            ) : null}
          </section>

          <section className="panel diff-panel">
            <h3>
              {fromRow && toRow
                ? `${fromRow.actor || shortSha(from)} (${shortSha(from)}) → ${
                    toRow.actor || shortSha(to)
                  } (${shortSha(to)})`
                : "Diff"}
              {stats ? (
                <span className="muted">
                  {" "}
                  · +{stats.add} −{stats.del}
                </span>
              ) : null}
            </h3>

            {!from && to ? (
              <p className="muted">
                Genesis revision — nothing before it. Select a later revision to
                see changes.
              </p>
            ) : null}
            {!from && !to ? (
              <p className="muted">Select a revision from the timeline.</p>
            ) : null}
            {loadingDiff ? <p className="muted">Loading diff…</p> : null}
            {diffError ? <p className="form-error">{diffError}</p> : null}

            {!loadingDiff && !diffError && hunks ? (
              hunks.length ? (
                <div className="diff-block">
                  {hunks.map((hunk, hunkIndex) => (
                    <div key={hunkIndex} className="diff-hunk">
                      <div className="diff-line is-hunk">{hunk.header}</div>
                      {hunk.lines.map((line, lineIndex) => (
                        <div key={lineIndex} className={`diff-line is-${line.type}`}>
                          <span className="diff-gutter" aria-hidden="true">
                            {line.type === "add"
                              ? "+"
                              : line.type === "del"
                                ? "−"
                                : " "}
                          </span>
                          <span className="diff-text">{line.text || " "}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="muted">No textual change.</p>
              )
            ) : null}
          </section>
        </>
      ) : null}

      {!loading && !error && !rows.length ? (
        <section className="panel">
          <p className="muted">No history for this piece.</p>
        </section>
      ) : null}
    </div>
  );
}
