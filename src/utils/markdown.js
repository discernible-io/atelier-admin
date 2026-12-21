import { marked } from "marked";

marked.setOptions({
  gfm: true,
  breaks: false,
});

/** Render markdown body fields to trusted HTML (content comes from the atelier gate). */
export function renderMarkdown(source) {
  const text = typeof source === "string" ? source : "";
  if (!text.trim()) return "";
  return marked.parse(text);
}

/** Body sections only — used for the rendered view (frontmatter is shown separately). */
export function documentBodyMarkdown(doc) {
  if (!doc) return "";
  return [
    "## Summary",
    "",
    doc.summary || "",
    "",
    "## Success Criteria",
    "",
    doc.success_criteria || "",
    "",
    "## Notes",
    "",
    doc.notes || "",
    "",
    "## Links",
    "",
    doc.links || "",
    "",
  ].join("\n");
}

/** Full markdown projection including YAML frontmatter (source view). */
export function documentToMarkdown(doc) {
  if (!doc) return "";
  const fm = [
    "---",
    `id: ${doc.id ?? ""}`,
    `kind: ${doc.kind ?? ""}`,
    `status: ${doc.status ?? ""}`,
    `close_reason: ${doc.close_reason ?? ""}`,
    `rodit_id: ${doc.rodit_id ?? ""}`,
    `owner: ${doc.owner ?? ""}`,
    `beneficiary: ${doc.beneficiary ?? doc.user ?? ""}`,
    `team: ${doc.team ?? ""}`,
    `due_date: ${doc.due_date ?? ""}`,
    `time: ${doc.time ?? ""}`,
    `scope: ${doc.scope ?? ""}`,
    `peer_card: ${doc.peer_card ?? ""}`,
    `inspired_by: ${doc.inspired_by ?? ""}`,
    `duplicate_of: ${doc.duplicate_of ?? ""}`,
    `approved_by: ${doc.approved_by ?? ""}`,
    `rev: ${doc.rev ?? ""}`,
    "---",
    "",
    documentBodyMarkdown(doc),
  ];
  return fm.join("\n");
}

/** Team roster ids from `## Links` `- member: <actor>` lines. */
export function teamMembersFromLinks(links) {
  const text = typeof links === "string" ? links : "";
  const members = [];
  for (const line of text.split("\n")) {
    const match = /^\s*-\s*member:\s*(\S+)\s*$/.exec(line);
    if (match) members.push(match[1]);
  }
  return members;
}
