/**
 * Peer-card detection from the persisted gate flag (atelier 1.9.6+).
 * @param {object | null | undefined} doc
 * @returns {boolean}
 */
export function isPeerCard(doc) {
  return doc?.peer_card === true;
}
