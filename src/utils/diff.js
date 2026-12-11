/**
 * Minimal unified-diff tooling (no dependency) for the gate's
 * GET /v1/pieces/{id}/diff?from&to — a git-blob based unified diff.
 */

const HUNK_RE = /^@@ -\d+(?:,\d+)? \+\d+(?:,\d+)? @@/;

/** Git metadata lines that carry no renderable diff content. */
const NOISE_PREFIXES = [
  "diff ",
  "index ",
  "old mode ",
  "new mode ",
  "new file mode ",
  "deleted file mode ",
  "similarity index ",
  "rename from ",
  "rename to ",
  "copy from ",
  "copy to ",
  "Binary files ",
  "GIT binary patch",
];

/**
 * Normalize the /diff response into unified-diff text.
 * Accepts a raw string (plain-text response) or a JSON envelope that
 * carries the diff under a common field name.
 */
export function extractDiffText(data) {
  if (typeof data === "string") return data;
  if (!data || typeof data !== "object") return "";
  for (const key of ["diff", "patch", "text", "body"]) {
    if (typeof data[key] === "string") return data[key];
  }
  return "";
}

/**
 * Parse unified-diff text into hunks.
 *
 * parseUnifiedDiff(text) → [{ header, lines: [{ type, text }] }]
 *   line type: "context" | "add" | "del"
 */
export function parseUnifiedDiff(text) {
  // A single trailing newline is a text artifact, not a blank context line.
  const source = String(text || "").replace(/\n$/, "").split("\n");
  const hunks = [];
  let current = null;

  for (const line of source) {
    if (HUNK_RE.test(line)) {
      current = { header: line, lines: [] };
      hunks.push(current);
      continue;
    }
    if (!current) continue; // preamble: file headers before the first hunk
    if (NOISE_PREFIXES.some((prefix) => line.startsWith(prefix))) continue;
    if (line.startsWith("--- ") || line.startsWith("+++ ")) continue;
    if (line.startsWith("\\ No newline")) continue;
    if (line.startsWith("+")) current.lines.push({ type: "add", text: line.slice(1) });
    else if (line.startsWith("-")) current.lines.push({ type: "del", text: line.slice(1) });
    else if (line.startsWith(" ")) current.lines.push({ type: "context", text: line.slice(1) });
    else if (line === "") current.lines.push({ type: "context", text: "" });
  }
  return hunks;
}

/** Added/removed line counts across all hunks. */
export function diffStats(hunks) {
  let add = 0;
  let del = 0;
  for (const hunk of Array.isArray(hunks) ? hunks : []) {
    for (const line of hunk.lines || []) {
      if (line.type === "add") add += 1;
      else if (line.type === "del") del += 1;
    }
  }
  return { add, del };
}
