import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { getPiece } from "../api/pieces";
import { DocLink } from "../components/DocLink";
import { SignatureHeader } from "../components/SignatureStatus";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import { shortSha } from "../utils/signature";
import {
  docsListNeighbors,
  docsListPath,
  docsListTitle,
} from "../utils/docsListQuery";
import { beneficiaryOf, ownerLabel } from "../utils/format";
import {
  documentBodyMarkdown,
  documentToMarkdown,
  renderMarkdown,
  teamMembersFromLinks,
} from "../utils/markdown";

function MetaRow({ label, value, title }) {
  if (value === undefined || value === null || value === "") return null;
  return (
    <div>
      <dt>{label}</dt>
      <dd title={title}>{value}</dd>
    </div>
  );
}

/** Path is omitted when it is only `{kind}/{id}.md` (already shown as title + kind). */
function pathForDisplay(doc) {
  const path = doc?.path;
  if (!path || !doc?.id) return path;
  const conventional = doc.kind ? `${doc.kind}/${doc.id}.md` : `${doc.id}.md`;
  if (path === conventional || path.endsWith(`/${doc.id}.md`)) return "";
  return path;
}

export function DocumentPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const at = searchParams.get("at") || "";
  const navigate = useNavigate();
  const [doc, setDoc] = useState(null);
  const [signature, setSignature] = useState(null);
  const [lastSigned, setLastSigned] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [tip, setTip] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  const neighbors = useMemo(() => docsListNeighbors(id), [id]);
  const listTitle = docsListTitle();
  const historical = Boolean(at);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getPiece(id, at ? { at } : {});
        if (!cancelled) {
          setDoc(data?.piece || null);
          setSignature(data?.signature || null);
          setLastSigned(
            data?.signature?.last_signed || data?.last_signed || null
          );
          setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
          setTip(data?.tip || "");
        }
      } catch (err) {
        logError("Document load failed", { message: err.message, id });
        if (!cancelled) {
          setDoc(null);
          setSignature(null);
          setLastSigned(null);
          setError(formatApiError(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, at]);

  useEffect(() => {
    function onKeyDown(event) {
      if (historical) return;
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      const tag = event.target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (event.key === "ArrowLeft" && neighbors.prevId) {
        event.preventDefault();
        navigate(`/docs/${encodeURIComponent(neighbors.prevId)}`);
      } else if (event.key === "ArrowRight" && neighbors.nextId) {
        event.preventDefault();
        navigate(`/docs/${encodeURIComponent(neighbors.nextId)}`);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [historical, navigate, neighbors.nextId, neighbors.prevId]);

  const markdown = useMemo(() => documentToMarkdown(doc), [doc]);
  const bodyMarkdown = useMemo(() => documentBodyMarkdown(doc), [doc]);
  const html = useMemo(() => renderMarkdown(bodyMarkdown), [bodyMarkdown]);
  const members = useMemo(
    () => (doc?.kind === "team" ? teamMembersFromLinks(doc.links) : []),
    [doc]
  );
  const events = Array.isArray(doc?.events) ? doc.events : [];

  return (
    <div className="page">
      <header className="page-header doc-header">
        <div>
          <p className="crumb">
            <Link to={docsListPath()}>{listTitle}</Link>
            {neighbors.index >= 0 ? (
              <span className="muted">
                {" "}
                · {neighbors.index + 1} / {neighbors.total}
              </span>
            ) : null}
          </p>
          <h2>{doc?.id || id}</h2>
          <p className="muted">
            {doc?.kind || "document"}
            {doc?.rev ? ` · rev ${shortSha(doc.rev)}` : ""}
            {tip ? ` · tip ${tip.slice(0, 8)}` : ""}
          </p>
          {doc ? (
            <SignatureHeader
              record={signature}
              lastSigned={
                signature && signature.attested === true ? null : lastSigned
              }
              pieceId={id}
              viewedSha={at || doc.rev || signature?.rev}
              context={{ surface: "piece", id }}
            />
          ) : null}
        </div>
        <div className="btn-row">
          <Link
            className={`btn btn-ghost${neighbors.prevId && !historical ? "" : " is-disabled"}`}
            to={
              neighbors.prevId && !historical
                ? `/docs/${encodeURIComponent(neighbors.prevId)}`
                : "#"
            }
            aria-disabled={!neighbors.prevId || historical}
            onClick={(e) => {
              if (!neighbors.prevId || historical) e.preventDefault();
            }}
            title="Previous document (←)"
          >
            ← Prev
          </Link>
          <Link
            className={`btn btn-ghost${neighbors.nextId && !historical ? "" : " is-disabled"}`}
            to={
              neighbors.nextId && !historical
                ? `/docs/${encodeURIComponent(neighbors.nextId)}`
                : "#"
            }
            aria-disabled={!neighbors.nextId || historical}
            onClick={(e) => {
              if (!neighbors.nextId || historical) e.preventDefault();
            }}
            title="Next document (→)"
          >
            Next →
          </Link>
          <button
            type="button"
            className={`btn btn-ghost${showRaw ? " is-active" : ""}`}
            onClick={() => setShowRaw((v) => !v)}
            disabled={!doc}
          >
            {showRaw ? "Rendered" : "Markdown source"}
          </button>
          <Link
            className="btn btn-ghost"
            to={`/docs/${encodeURIComponent(id)}/history`}
            title="Timeline and diff"
          >
            History
          </Link>
          {historical ? (
            <Link className="btn btn-ghost" to={`/docs/${encodeURIComponent(id)}`}>
              Current tip
            </Link>
          ) : null}
        </div>
      </header>

      {historical ? (
        <p className="history-banner" role="status">
          Historical read at {shortSha(at)} — this is not the current tip.
        </p>
      ) : null}
      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      {doc ? (
        <>
          <section className="panel meta-panel">
            <h3>Frontmatter</h3>
            <dl className="detail-list meta-grid">
              <MetaRow label="Status" value={doc.status} />
              <MetaRow label="Due date" value={doc.due_date} />
              <MetaRow label="Time" value={doc.time} />
              <MetaRow label="Owner" value={ownerLabel(doc)} />
              <MetaRow
                label="Team"
                value={
                  doc.team ? (
                    <DocLink id={doc.team}>
                      {doc.team}
                    </DocLink>
                  ) : (
                    ""
                  )
                }
              />
              <MetaRow
                label="Beneficiary"
                value={!doc.owner ? beneficiaryOf(doc) : ""}
              />
              <MetaRow label="Scope" value={doc.scope} />
              <MetaRow
                label="Peer card"
                value={doc.peer_card === true ? "yes" : doc.peer_card === false ? "no" : ""}
              />
              <MetaRow
                label="Inspired by"
                value={
                  doc.inspired_by ? (
                    <DocLink id={doc.inspired_by}>{doc.inspired_by}</DocLink>
                  ) : (
                    ""
                  )
                }
              />
              <MetaRow
                label="Duplicate of"
                value={
                  doc.duplicate_of ? (
                    <DocLink id={doc.duplicate_of}>{doc.duplicate_of}</DocLink>
                  ) : (
                    ""
                  )
                }
              />
              <MetaRow label="Close reason" value={doc.close_reason} />
              <MetaRow
                label="Rodit id"
                value={doc.rodit_id && doc.rodit_id !== doc.owner ? doc.rodit_id : ""}
              />
              <MetaRow label="Approved by" value={doc.approved_by} />
              <MetaRow label="Rev" value={doc.rev} title={doc.rev} />
              <MetaRow label="Path" value={pathForDisplay(doc)} />
            </dl>
            {warnings.length > 0 ? (
              <ul className="warning-list">
                {warnings.map((w) => (
                  <li key={String(w)}>{String(w)}</li>
                ))}
              </ul>
            ) : null}
          </section>

          {members.length > 0 ? (
            <section className="panel">
              <h3>Roster</h3>
              <ul className="roster-list">
                {members.map((member) => (
                  <li key={member}>{member}</li>
                ))}
              </ul>
            </section>
          ) : null}

          {events.length > 0 ? (
            <section className="panel">
              <h3>Events</h3>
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

          <section className="panel doc-panel">
            {showRaw ? (
              <pre className="markdown-source">{markdown}</pre>
            ) : (
              <article
                className="markdown-body"
                dangerouslySetInnerHTML={{ __html: html }}
              />
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}
