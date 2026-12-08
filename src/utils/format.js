/** Last 6 characters of a team document id for compact UI display. */
export function shortTeamId(team) {
  const value = String(team || "").trim();
  if (!value) return "";
  return value.length <= 6 ? value : value.slice(-6);
}
