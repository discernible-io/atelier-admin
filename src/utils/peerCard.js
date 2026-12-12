/**
 * Peer-card id shape used when the gate predates `?peer_card=` (atelier < 1.9.6)
 * or when list rows omit a persisted flag. Prefer the list filter once deployed.
 * @param {object | null | undefined} doc
 * @returns {boolean}
 */
export function isPeerCard(doc) {
  const id = String(doc?.id || "");
  if (!id.includes("-")) return false;
  const owner = String(doc?.owner || "");
  const rodit = String(doc?.rodit_id || "");
  if (owner && id.startsWith(`${owner}-`)) return true;
  if (rodit && id.startsWith(`${rodit}-`)) return true;
  return false;
}
