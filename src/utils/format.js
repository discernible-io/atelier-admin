/** Owner principal with its freeform nickname, e.g. "principal · nickname". */
export function ownerLabel(doc) {
  if (!doc?.owner) return "";
  return doc.user ? `${doc.owner} · ${doc.user}` : doc.owner;
}
