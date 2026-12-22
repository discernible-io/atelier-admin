import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { logError } from "../utils/log";
import {
  FILESIGN_HASH_HELPER,
  FILESIGN_PASTE_HELPER,
  SIGNATURE_HELPER,
  actorOf,
  filesignEnvelopeHash,
  filesignHashesMatch,
  filesignPackage,
  filesignPasteJson,
  filesignRequestHash,
  shortSha,
  signatureChipClass,
  signatureChipLabel,
  signatureStatus,
  signerDiffers,
  statusCopy,
} from "../utils/signature";

function ReasonList({ reasons }) {
  if (!Array.isArray(reasons) || reasons.length === 0) return null;
  return (
    <ul className="sig-reasons">
      {reasons.map((reason) => (
        <li key={String(reason)}>{String(reason)}</li>
      ))}
    </ul>
  );
}

export function SignatureChip({
  record,
  status: statusProp,
  context,
  expandable = false,
  expanded,
  onToggle,
}) {
  const status = statusProp || signatureStatus(record, context);
  const label = signatureChipLabel(status);
  const className = signatureChipClass(status);
  if (!expandable) {
    return (
      <span className={className} title={label}>
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      className={`${className} sig-chip-btn`}
      aria-expanded={Boolean(expanded)}
      onClick={onToggle}
      title={label}
    >
      {label}
    </button>
  );
}

export function SignatureClaim({ statement }) {
  if (!statement) return null;
  return (
    <blockquote className="sig-claim">
      <span className="muted">Signer’s claim</span>
      <p>“{statement}”</p>
    </blockquote>
  );
}

export function SignatureHashCompare({ record }) {
  const pkg = filesignPackage(record);
  const expected = filesignEnvelopeHash(pkg);
  const [computed, setComputed] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    setComputed("");
    setError("");
    if (!pkg) return undefined;
    (async () => {
      try {
        const hash = await filesignRequestHash(pkg);
        if (!cancelled) setComputed(hash);
      } catch (err) {
        logError("Filesign request hash failed", {
          message: err.message,
          operation: "signature.hash",
        });
        if (!cancelled) setError("Could not hash filesign.request in this browser.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pkg]);

  if (!pkg) return null;

  const match = computed ? filesignHashesMatch(computed, expected) : null;

  return (
    <div className="sig-hash">
      <p className="muted">{FILESIGN_HASH_HELPER}</p>
      <dl className="detail-list meta-grid">
        <div>
          <dt>Browser-side Computed hash</dt>
          <dd>
            {error ? (
              <span className="form-error">{error}</span>
            ) : computed ? (
              <code>{computed}</code>
            ) : (
              <span className="muted">Hashing…</span>
            )}
          </dd>
        </div>
        <div>
          <dt>Envelope hash</dt>
          <dd>{expected ? <code>{expected}</code> : "—"}</dd>
        </div>
        <div>
          <dt>Comparison</dt>
          <dd>
            {match === true ? (
              <span className="badge sig-chip sig-signed">Match</span>
            ) : match === false ? (
              <span className="badge sig-chip sig-failed">Mismatch</span>
            ) : (
              <span className="muted">—</span>
            )}
          </dd>
        </div>
      </dl>
    </div>
  );
}

export function SignaturePackageBox({ record }) {
  const pkg = filesignPackage(record);
  const [copied, setCopied] = useState(false);
  const textRef = useRef(null);
  if (!pkg) return null;
  const text = filesignPasteJson(pkg);

  async function copyPackage() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
    } catch {
      textRef.current?.focus();
      textRef.current?.select();
      setCopied(false);
    }
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="sig-package">
      <div className="sig-package-head">
        <p className="muted">{FILESIGN_PASTE_HELPER}</p>
        <button type="button" className="btn btn-ghost" onClick={copyPackage}>
          {copied ? "Copied" : "Copy package"}
        </button>
      </div>
      <textarea
        ref={textRef}
        className="sig-package-text"
        readOnly
        spellCheck={false}
        value={text}
        aria-label="Filesign package JSON"
        onFocus={(event) => event.target.select()}
      />
    </div>
  );
}

export function SignatureDetail({ record, status, sha }) {
  const actor = actorOf(record);
  const who = record?.who;
  return (
    <div className="sig-detail">
      <p>{statusCopy(status, who)}</p>
      <dl className="detail-list meta-grid">
        {who ? (
          <div>
            <dt>Signer</dt>
            <dd>{who}</dd>
          </div>
        ) : null}
        {actor ? (
          <div>
            <dt>Actor</dt>
            <dd>
              {actor}
              {signerDiffers(record) ? (
                <span className="muted"> · git Actor trailer</span>
              ) : null}
            </dd>
          </div>
        ) : null}
        {record?.claimType ? (
          <div>
            <dt>Claim type</dt>
            <dd>{record.claimType}</dd>
          </div>
        ) : null}
        {typeof record?.verified === "boolean" ? (
          <div>
            <dt>Verified</dt>
            <dd>{record.verified ? "true" : "false"}</dd>
          </div>
        ) : null}
        {sha || record?.rev || record?.sha || record?.seq ? (
          <div>
            <dt>Revision</dt>
            <dd title={sha || record.rev || record.sha || record.seq}>
              <code>{sha || record.rev || record.sha || record.seq}</code>
            </dd>
          </div>
        ) : null}
      </dl>
      <SignatureClaim statement={record?.claimStatement} />
      {Array.isArray(record?.reasons) && record.reasons.length ? (
        <>
          <p className="muted">Reasons</p>
          <ReasonList reasons={record.reasons} />
        </>
      ) : null}
      <SignatureHashCompare record={record} />
      <SignaturePackageBox record={record} />
      <p className="muted sig-helper">{SIGNATURE_HELPER}</p>
    </div>
  );
}

export function SignatureHeader({
  record,
  lastSigned,
  pieceId,
  viewedSha,
  context,
}) {
  const [open, setOpen] = useState(false);
  const status = signatureStatus(record, {
    ...context,
    sha: viewedSha || record?.rev,
  });
  const unsigned = status === "unsigned";
  const rev = record?.rev || viewedSha;
  const signedPointer = lastSigned || record?.last_signed || null;

  return (
    <div className="sig-header">
      <div className="sig-header-row">
        <SignatureChip
          record={record}
          status={status}
          expandable
          expanded={open}
          onToggle={() => setOpen((value) => !value)}
        />
        {status === "signed" && record?.who ? (
          <span className="sig-who">{record.who}</span>
        ) : null}
        {status === "signed" && record?.claimType ? (
          <span className="badge">{record.claimType}</span>
        ) : null}
        {rev ? <code className="history-sha">{shortSha(rev)}</code> : null}
      </div>
      {unsigned && signedPointer?.seq ? (
        <p className="muted sig-last-signed">
          Last signed at{" "}
          <Link
            to={`/docs/${encodeURIComponent(pieceId)}/history?to=${encodeURIComponent(
              signedPointer.seq
            )}`}
          >
            {shortSha(signedPointer.seq)}
          </Link>{" "}
          by {signedPointer.who || signedPointer.by || "—"}
        </p>
      ) : null}
      {open ? <SignatureDetail record={record} status={status} sha={rev} /> : null}
      {!open ? <p className="muted sig-helper">{SIGNATURE_HELPER}</p> : null}
    </div>
  );
}

export function SignaturePanel({
  record,
  sha,
  context,
  title = "Signature",
  className = "",
}) {
  const status = signatureStatus(record, { ...context, sha });
  return (
    <section className={`panel sig-panel${className ? ` ${className}` : ""}`}>
      <h3>
        {title}{" "}
        <SignatureChip record={record} status={status} context={context} />
      </h3>
      <SignatureDetail record={record} status={status} sha={sha} />
    </section>
  );
}
