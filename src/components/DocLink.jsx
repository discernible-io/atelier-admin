import { Link } from "react-router-dom";

/** Navigable document id (or related team id) link. */
export function DocLink({ id, children, title, className }) {
  const value = id == null ? "" : String(id).trim();
  if (!value) return children ?? null;
  return (
    <Link
      className={className ? `doc-link ${className}` : "doc-link"}
      to={`/docs/${encodeURIComponent(value)}`}
      title={title || value}
    >
      {children ?? value}
    </Link>
  );
}
