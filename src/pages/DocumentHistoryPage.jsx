import { useEffect, useMemo, useState } from "react";
import {
  Link,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {
  getPieceAttestations,
  getPieceDiff,
  getPieceHistory,
} from "../api/pieces";
import { SignatureChip, SignaturePanel } from "../components/SignatureStatus";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import { diffStats, extractDiffText, parseUnifiedDiff } from "../utils/diff";
import { docsListPath, docsListTitle } from "../utils/docsListQuery";
import {
  joinHistoryAttestation,
  shortSha,
  signatureStatus,
} from "../utils/signature";

const PAGE_LIMIT = 50;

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

function rowLabel(row) {
  if (!row) return "—";
  return `${shortSha(row.sha, 7)} · ${typeLabel(row.type)} · ${atLabel(row.at)}`;
}

function PairSummaryRow({ side, row, status }) {
  if (!row) {
    return (
      <div className="history-summary-row">
        <span className="history-side">{side}</span>
        <span className="muted">—</span>
      </div>
    );
  }
  return (
    <div
      className="history-summary-row"
      title={row.message || "no commit message"}
    >
      <span className="history-side">{side}</span>
      <span className={`badge ${typeBadgeClass(row.type)}`}>
        {typeLabel(row.type)}
      </span>
      {status ? <SignatureChip status={status} /> : null}
      <span className="history-actor">{row.actor || "—"}</span>
      <span className="muted">{atLabel(row.at)}</span>
      {row.close_reason ? (
        <span className="muted">close: {row.close_reason}</span>
      ) : null}
      {Array.isArray(row.changed_fields) && row.changed_fields.length ? (
        <span className="history-fields">
          {row.changed_fields.map((field) => (
            <code key={field}>{field}</code>
          ))}
        </span>
      ) : null}
      <code className="history-sha">{shortSha(row.sha, 7)}</code>
    </div>
  );
}

export function DocumentHistoryPage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const [rows, setRows] = useState([]);
  const [attestations, setAttestations] = useState([]);
  const [events, setEvents] = useState([]);
  const [nextBefore, setNextBefore] = useState("");
  const [piecePath, setPiecePath] = useState("");
  const [tip, setTip] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [sigFilter, setSigFilter] = useState("all");

  const [hunks, setHunks] = useState(null);
  const [loadingDiff, setLoadingDiff] = useState(false);
  const [diffError, setDiffError] = useState("");

  const attestationBySeq = useMemo(() => {
    const map = new Map();
    for (const row of attestations) {
      if (row?.seq) map.set(row.seq, row);
    }
    return map;
  }, [attestations]);

  function recordFor(commit) {
    return joinHistoryAttestation(commit, attestationBySeq.get(commit?.sha));
  }

  function statusFor(commit) {
    return signatureStatus(recordFor(commit), {
      surface: "history",
      id,
      sha: commit?.sha,
    });
  }

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const [data, trail] = await Promise.all([
          getPieceHistory(id, { limit: PAGE_LIMIT }),
          getPieceAttestations(id, { limit: PAGE_LIMIT }).catch((err) => {
            logError("Attestations load failed", { message: err.message, id });
            return null;
          }),
        ]);
        if (cancelled) return;
        setRows(Array.isArray(data?.commits) ? data.commits : []);
        setEvents(Array.isArray(data?.events) ? data.events : []);
        setNextBefore(data?.next_before || "");
        setPiecePath(data?.path || "");
        setTip(data?.tip || "");
        setAttestations(
          Array.isArray(trail?.attestations) ? trail.attestations : []
        );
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
      const [data, trail] = await Promise.all([
        getPieceHistory(id, {
          limit: PAGE_LIMIT,
          before: nextBefore,
        }),
        getPieceAttestations(id, {
          limit: PAGE_LIMIT,
          before: nextBefore,
        }).catch((err) => {
          logError("Attestations page load failed", { message: err.message, id });
          return null;
        }),
      ]);
      const commits = Array.isArray(data?.commits) ? data.commits : [];
      setRows((prev) => {
        const seen = new Set(prev.map((row) => row.sha));
        return [...prev, ...commits.filter((row) => !seen.has(row.sha))];
      });
      const more = Array.isArray(trail?.attestations) ? trail.attestations : [];
      setAttestations((prev) => {
        const seen = new Set(prev.map((row) => row.seq));
        return [...prev, ...more.filter((row) => !seen.has(row.seq))];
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
  const toRecord = toRow ? recordFor(toRow) : null;
  const toStatus = toRow ? statusFor(toRow) : null;

  const visibleRows = useMemo(() => {
    if (sigFilter === "all") return rows;
    return rows.filter((row) => statusFor(row) === sigFilter);
    // statusFor closes over attestations + id; rows/sigFilter drive the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, attestations, sigFilter, id]);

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
            <Link to={docsListPath()}>{docsListTitle()}</Link>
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
            Timeline, signatures, and diff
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
          {to ? (
            <Link
              className="btn btn-ghost"
              to={`/docs/${encodeURIComponent(id)}?at=${encodeURIComponent(to)}`}
            >
              Open revision
            </Link>
          ) : null}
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

      {!loading && events.length ? (
        <section className="panel">
          <h3>Frontmatter events</h3>
          <p className="muted">
            Tip events tail — paging older commits does not page this list.
          </p>
          <ol className="event-timeline">
            {events.map((event, index) => (
              <li key={`${event?.type || "event"}-${event?.at || index}`}>
                <span className="badge">{event?.type || "event"}</span>
                <span>{event?.by || event?.actor || "—"}</span>
                <span className="muted">{event?.at || ""}</span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {!loading && rows.length ? (
        <>
          <section className="panel history-panel">
            <div className="history-head">
              <label>
                Before
                <select
                  value={from}
                  onChange={(e) => selectPair(e.target.value, to)}
                >
                  <option value="">—</option>
                  {rows.map((row) => (
                    <option key={row.sha} value={row.sha}>
                      {rowLabel(row)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                After
                <select
                  value={to}
                  onChange={(e) => selectPair(from, e.target.value)}
                >
                  <option value="">—</option>
                  {rows.map((row) => (
                    <option key={row.sha} value={row.sha}>
                      {rowLabel(row)}
                    </option>
                  ))}
                </select>
              </label>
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
            </div>

            <div className="history-summary">
              <PairSummaryRow
                side="After"
                row={toRow}
                status={toStatus}
              />
              <PairSummaryRow
                side="Before"
                row={fromRow}
                status={fromRow ? statusFor(fromRow) : null}
              />
            </div>
          </section>

          <section className="panel">
            <div className="history-commit-head">
              <h3>Commits</h3>
              <label className="history-sig-filter">
                Signature
                <select
                  value={sigFilter}
                  onChange={(e) => setSigFilter(e.target.value)}
                >
                  <option value="all">All</option>
                  <option value="signed">Signed</option>
                  <option value="failed">Failed</option>
                </select>
              </label>
            </div>
            <ol className="history-commit-list">
              {visibleRows.map((row) => {
                const selected = row.sha === to;
                const status = statusFor(row);
                return (
                  <li key={row.sha}>
                    <button
                      type="button"
                      className={`history-commit-row${selected ? " is-selected" : ""}`}
                      onClick={() => stepTo(row)}
                    >
                      <span className={`badge ${typeBadgeClass(row.type)}`}>
                        {typeLabel(row.type)}
                      </span>
                      <SignatureChip status={status} />
                      <span className="history-actor">{row.actor || "—"}</span>
                      <span className="muted">{atLabel(row.at)}</span>
                      <code className="history-sha">{shortSha(row.sha, 7)}</code>
                    </button>
                  </li>
                );
              })}
            </ol>
            {!visibleRows.length ? (
              <p className="muted">No commits match this signature filter.</p>
            ) : null}
          </section>

          {toRow ? (
            <SignaturePanel
              record={toRecord}
              sha={toRow.sha}
              context={{ surface: "history", id, sha: toRow.sha }}
              title="After revision"
            />
          ) : null}

          <section className="panel diff-panel">
            <h3>
              {fromRow && toRow
                ? `${fromRow.actor || shortSha(from, 7)} (${shortSha(from, 7)}) → ${
                    toRow.actor || shortSha(to, 7)
                  } (${shortSha(to, 7)})`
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
              <p className="muted">Select a revision above.</p>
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
