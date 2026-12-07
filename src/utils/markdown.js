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

/** Rebuild a readable markdown document from the public doc projection. */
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
    `user: ${doc.user ?? ""}`,
    `team: ${doc.team ?? ""}`,
    `due_date: ${doc.due_date ?? ""}`,
    `approved_by: ${doc.approved_by ?? ""}`,
    "---",
    "",
    `# ${doc.id ?? "document"}`,
    "",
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
  ];
  return fm.join("\n");
}
