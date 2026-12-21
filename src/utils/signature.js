import { logWarn } from "./log.js";

export const SIGNATURE_HELPER =
  "A signature proves authorship of this revision. It does not prove the claim in the piece.";

export const SIGNATURE_COPY = {
  unsigned: "This revision has no Filesign trailer.",
  failed: "A Filesign trailer is present and did not verify.",
};

const seenMisses = new Set();

export function shortSha(sha, length = 8) {
  return String(sha || "").slice(0, length);
}

export function actorOf(record) {
  return record?.actor || record?.by || "";
}

export function signerDiffers(record) {
  const who = String(record?.who || "").trim();
  const actor = String(actorOf(record) || "").trim();
  return Boolean(who && actor && who !== actor);
}

function missKey(context) {
  return `${context.surface || "?"}:${context.id || ""}:${context.sha || ""}`;
}

function noteAttestedMiss(context) {
  const key = missKey(context);
  if (seenMisses.has(key)) return;
  seenMisses.add(key);
  logWarn("Signature contract miss: attested missing", {
    operation: "signature.status",
    surface: context.surface,
    id: context.id,
    sha: context.sha,
  });
}

/**
 * unsigned / signed / failed.
 * Missing `attested` is a contract miss: log once and render Unsigned.
 * When attested is true, verified true is Signed; otherwise Signature failed.
 * An informational offline API-challenge reason does not change a verified chip.
 */
export function signatureStatus(record, context = {}) {
  if (!record || typeof record.attested !== "boolean") {
    noteAttestedMiss(context);
    return "unsigned";
  }
  if (record.attested !== true) return "unsigned";
  if (record.verified === true) return "signed";
  return "failed";
}

/** Feed chips are presence-only. Verification lives on history / attestations. */
export function feedAttestedStatus(event, context = {}) {
  if (!event || typeof event.attested !== "boolean") {
    noteAttestedMiss({ ...context, surface: context.surface || "feed" });
    return "unsigned";
  }
  return event.attested === true ? "signed" : "unsigned";
}

export function signatureChipLabel(status) {
  if (status === "signed") return "Signed";
  if (status === "failed") return "Signature failed";
  return "Unsigned";
}

export function signatureChipClass(status) {
  if (status === "signed") return "badge sig-chip sig-signed";
  if (status === "failed") return "badge sig-chip sig-failed";
  return "badge sig-chip sig-unsigned";
}

export function signedCopy(who) {
  const signer = String(who || "").trim();
  return signer ? `${signer} signed these exact bytes.` : "These exact bytes were signed.";
}

export function statusCopy(status, who) {
  if (status === "signed") return signedCopy(who);
  if (status === "failed") return SIGNATURE_COPY.failed;
  return SIGNATURE_COPY.unsigned;
}

/**
 * Join a history commit to an attestation row on sha/seq.
 * History `type` is semantic; attestation `type` is git A/M/D — never join on type.
 * History `attested` stays the history value; signer fields fill only when history omitted them.
 */
export function joinHistoryAttestation(commit, attestation) {
  if (!commit) return null;
  if (!attestation || attestation.seq !== commit.sha) {
    return { ...commit, actor: actorOf(commit) };
  }
  return {
    ...commit,
    actor: actorOf(commit) || attestation.by || "",
    by: commit.by || attestation.by,
    who: commit.who ?? attestation.who,
    claimType: commit.claimType ?? attestation.claimType,
    claimStatement: commit.claimStatement ?? attestation.claimStatement,
    verified: commit.verified ?? attestation.verified,
    reasons: commit.reasons ?? attestation.reasons,
  };
}
