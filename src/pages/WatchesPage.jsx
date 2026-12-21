import { useEffect, useState } from "react";
import { getFeedWatches } from "../api/gate";
import { DocLink } from "../components/DocLink";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";

function WatchList({ title, ids, link }) {
  const items = Array.isArray(ids) ? ids : [];
  return (
    <section className="panel">
      <h3>{title}</h3>
      {items.length ? (
        <ul className="roster-list">
          {items.map((id) => (
            <li key={id}>{link ? <DocLink id={id}>{id}</DocLink> : id}</li>
          ))}
        </ul>
      ) : (
        <p className="muted">None.</p>
      )}
    </section>
  );
}

export function WatchesPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const watches = await getFeedWatches();
        if (!cancelled) setData(watches);
      } catch (err) {
        logError("Watches load failed", { message: err.message });
        if (!cancelled) setError(formatApiError(err));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const watches = data?.watches || {};
  const push = watches.push || {};
  const recent = Array.isArray(push.recent) ? push.recent : [];

  return (
    <div className="page">
      <header className="page-header">
        <h2>Watches</h2>
        <p className="muted">
          Read-only feed watches for {data?.actor || "this session"}.
        </p>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      {data ? (
        <>
          <WatchList title="Pieces" ids={watches.pieces} link />
          <WatchList title="Teams" ids={watches.teams} link />
          <WatchList title="Prefixes" ids={watches.prefixes} />
          <section className="panel">
            <h3>Push</h3>
            <dl className="detail-list meta-grid">
              <div>
                <dt>Mode</dt>
                <dd>{push.mode || "—"}</dd>
              </div>
              <div>
                <dt>Webhook</dt>
                <dd>{push.webhook_url || "—"}</dd>
              </div>
              <div>
                <dt>Push secret</dt>
                <dd>{push.has_push_secret ? "set" : "unset"}</dd>
              </div>
            </dl>
            {recent.length ? (
              <ol className="event-timeline">
                {recent.map((row, index) => (
                  <li key={`${row.at || "push"}-${index}`}>
                    <span className="badge">{row.ok ? "ok" : "failed"}</span>
                    <span className="muted">{row.at || ""}</span>
                    <span>{row.error || row.causeCode || ""}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">No recent push attempts.</p>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
