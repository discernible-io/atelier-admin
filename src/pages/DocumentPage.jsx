import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { getDoc } from "../api/docs";
import { formatApiError } from "../utils/errors";
import { logError } from "../utils/log";
import { docsListPath } from "../utils/docsListQuery";
import { shortTeamId } from "../utils/format";
import {
  documentBodyMarkdown,
  documentToMarkdown,
  renderMarkdown,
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
  const [doc, setDoc] = useState(null);
  const [warnings, setWarnings] = useState([]);
  const [tip, setTip] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showRaw, setShowRaw] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError("");
      try {
        const data = await getDoc(id);
        if (!cancelled) {
          setDoc(data?.doc || null);
          setWarnings(Array.isArray(data?.warnings) ? data.warnings : []);
          setTip(data?.tip || "");
        }
      } catch (err) {
        logError("Document load failed", { message: err.message, id });
        if (!cancelled) {
          setDoc(null);
          setError(formatApiError(err));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const markdown = useMemo(() => documentToMarkdown(doc), [doc]);
  const bodyMarkdown = useMemo(() => documentBodyMarkdown(doc), [doc]);
  const html = useMemo(() => renderMarkdown(bodyMarkdown), [bodyMarkdown]);

  return (
    <div className="page">
      <header className="page-header doc-header">
        <div>
          <p className="crumb">
            <Link to={docsListPath()}>Documents</Link>
          </p>
          <h2>{doc?.id || id}</h2>
          <p className="muted">
            {doc?.kind || "document"}
            {tip ? ` · tip ${tip.slice(0, 8)}` : ""}
          </p>
        </div>
        <div className="btn-row">
          <button
            type="button"
            className={`btn btn-ghost${showRaw ? " is-active" : ""}`}
            onClick={() => setShowRaw((v) => !v)}
            disabled={!doc}
          >
            {showRaw ? "Rendered" : "Markdown source"}
          </button>
        </div>
      </header>

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading…</p> : null}

      {doc ? (
        <>
          <section className="panel meta-panel">
            <h3>Frontmatter</h3>
            <dl className="detail-list meta-grid">
              <MetaRow label="Status" value={doc.status} />
              <MetaRow label="Due date" value={doc.due_date} />
              <MetaRow
                label="Owner"
                value={
                  doc.owner
                    ? doc.user
                      ? `${doc.owner} · ${doc.user}`
                      : doc.owner
                    : ""
                }
              />
              <MetaRow
                label="Team"
                value={shortTeamId(doc.team)}
                title={doc.team || undefined}
              />
              <MetaRow
                label="User"
                value={!doc.owner && doc.user ? doc.user : ""}
              />
              <MetaRow label="Close reason" value={doc.close_reason} />
              <MetaRow
                label="Rodit id"
                value={doc.rodit_id && doc.rodit_id !== doc.owner ? doc.rodit_id : ""}
              />
              <MetaRow label="Approved by" value={doc.approved_by} />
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
