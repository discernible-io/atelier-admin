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

export const FILESIGN_PASTE_HELPER =
  "Copy this identyclaw.filesign.v1 package for independent verification. Hash filesign.request, not the markdown body.";

/** Stored trailer package from a signed read row, or null. */
export function filesignPackage(record) {
  const pkg = record?.filesign;
  if (!pkg || typeof pkg !== "object") return null;
  if (!pkg.envelope || typeof pkg.envelope !== "object") return null;
  if (!pkg.agentSig || !pkg.publicKey || !pkg.request) return null;
  return pkg;
}

/** Pretty JSON a relying party can paste into a filesign verifier. */
export function filesignPasteJson(pkg) {
  if (!pkg) return "";
  return JSON.stringify(
    {
      envelope: pkg.envelope,
      agentSig: pkg.agentSig,
      publicKey: pkg.publicKey,
      request: pkg.request,
    },
    null,
    2
  );
}

export const FILESIGN_HASH_HELPER =
  "SHA-256 of filesign.request, the canonical mutation bytes that were signed.";

/** Lowercase hex digest, stripping an optional sha256: prefix. */
export function normalizeFilesignHash(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/^sha256:/, "");
}

export function filesignEnvelopeHash(pkg) {
  return normalizeFilesignHash(pkg?.envelope?.hash);
}

export function filesignHashesMatch(computed, expected) {
  const left = normalizeFilesignHash(computed);
  const right = normalizeFilesignHash(expected);
  return Boolean(left && right && left === right);
}

/** SHA-256 hex of UTF-8 text. Uses Web Crypto in the browser and in Node tests. */
export async function sha256Hex(text) {
  const bytes = new TextEncoder().encode(String(text ?? ""));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0")
  ).join("");
}

/** Frontend hash of the signed filesign.request string. */
export async function filesignRequestHash(pkg) {
  if (!pkg || typeof pkg.request !== "string" || !pkg.request) return "";
  return sha256Hex(pkg.request);
}
