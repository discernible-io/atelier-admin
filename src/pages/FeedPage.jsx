import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { getFeed, getFeedHealth, getWorkflowDrift } from "../api/gate";
import { DocLink } from "../components/DocLink";
import { SignatureChip } from "../components/SignatureStatus";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import { feedAttestedStatus, shortSha } from "../utils/signature";

function atLabel(at) {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return String(at || "—");
  return date.toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

export function FeedPage() {
  const [events, setEvents] = useState([]);
  const [next, setNext] = useState("");
  const [tip, setTip] = useState("");
  const [health, setHealth] = useState(null);
  const [drift, setDrift] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadNewest() {
    setLoading(true);
    setError("");
    try {
      const [feed, feedHealth, workflow] = await Promise.all([
        getFeed({ limit: 50 }),
        getFeedHealth(),
        getWorkflowDrift(),
      ]);
      const rows = Array.isArray(feed?.events) ? [...feed.events].reverse() : [];
      setEvents(rows);
      setNext(feed?.next || "");
      setTip(feed?.tip || "");
      setHealth(feedHealth);
      setDrift(workflow);
    } catch (err) {
      logError("Feed load failed", { message: err.message });
      setError(formatApiError(err));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadNewest();
  }, []);

  const findings = Array.isArray(drift?.findings) ? drift.findings : [];

  return (
    <div className="page">
      <header className="page-header doc-header">
        <div>
          <h2>Feed</h2>
          <p className="muted">
            Newest changes first
            {tip ? ` · tip ${tip.slice(0, 8)}` : ""}.
          </p>
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-ghost" onClick={loadNewest}>
            Refresh
          </button>
        </div>
      </header>

      <section className="panel ops-strip">
        <p>
          Feed health:{" "}
          <strong>{health?.healthy ? "healthy" : health ? "unhealthy" : "—"}</strong>
          {health
            ? ` · ${health.events_projected}/${health.doc_changes} events · walk ${health.walk_commits}/${health.walk_cap}`
            : ""}
        </p>
        <p>
          Workflow drift:{" "}
          <strong>{findings.length ? `${findings.length} finding(s)` : "none"}</strong>
        </p>
        {findings.length > 0 ? (
          <ul className="warning-list">
            {findings.map((finding, index) => (
              <li key={index}>{typeof finding === "string" ? finding : JSON.stringify(finding)}</li>
            ))}
          </ul>
        ) : null}
        {next ? (
          <p className="muted">Resume cursor {shortSha(next)}</p>
        ) : null}
      </section>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      <section className="panel">
        <ol className="feed-list">
          {events.map((event) => (
            <li key={`${event.seq}-${event.piece}`}>
              <div className="feed-row">
                <span className="badge">{event.type || "event"}</span>
                <SignatureChip
                  status={feedAttestedStatus(event, {
                    surface: "feed",
                    id: event.piece,
                    sha: event.tip || event.seq,
                  })}
                />
                <DocLink id={event.piece}>{event.piece}</DocLink>
                <span className="muted">{event.by || "—"}</span>
                <span className="muted">{atLabel(event.at)}</span>
                {event.scope ? <span className="badge">{event.scope}</span> : null}
              </div>
              <p className="feed-summary">
                {event.summary || "—"}
                {event.tip ? (
                  <>
                    {" "}
                    <Link to={`/docs/${encodeURIComponent(event.piece)}/history?to=${encodeURIComponent(event.tip)}`}>
                      {shortSha(event.tip)}
                    </Link>
                  </>
                ) : null}
              </p>
              {Array.isArray(event.changed_fields) && event.changed_fields.length ? (
                <p className="history-fields">
                  {event.changed_fields.map((field) => (
                    <code key={field}>{field}</code>
                  ))}
                </p>
              ) : null}
            </li>
          ))}
        </ol>
        {!loading && events.length === 0 ? (
          <p className="muted">No feed events.</p>
        ) : null}
      </section>
    </div>
  );
}
