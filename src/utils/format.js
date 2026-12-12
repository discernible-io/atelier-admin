/** Beneficiary nickname from a piece (atelier 1.9+; legacy `user` alias). */
export function beneficiaryOf(doc) {
  if (!doc) return "";
  return doc.beneficiary || doc.user || "";
}

/** Owner principal with its freeform nickname, e.g. "principal · nickname". */
export function ownerLabel(doc) {
  if (!doc?.owner) return "";
  const nick = beneficiaryOf(doc);
  return nick ? `${doc.owner} · ${nick}` : doc.owner;
}
