/**
 * Atelier peer-card discovery (skill 1.8+): id prefix `{actor}-`
 * where actor is `owner` or `rodit_id`.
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
