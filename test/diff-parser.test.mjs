import assert from "node:assert/strict";
import { describe, it } from "node:test";

import {
  diffStats,
  extractDiffText,
  parseUnifiedDiff,
} from "../src/utils/diff.js";

const SAMPLE = [
  "diff --git a/work/x.md b/work/x.md",
  "index 111111..222222 100644",
  "--- a/work/x.md",
  "+++ b/work/x.md",
  "@@ -1,4 +1,5 @@",
  " context line",
  "-removed line",
  "+added line",
  "+added line 2",
  " still context",
  "\\ No newline at end of file",
].join("\n");

describe("extractDiffText", () => {
  it("passes raw text through", () => {
    const raw = "@@ -1 +1 @@\n-a\n+b";
    assert.equal(extractDiffText(raw), raw);
  });

  it("reads the diff out of a JSON envelope", () => {
    assert.equal(extractDiffText({ diff: "-a\n+b" }), "-a\n+b");
    assert.equal(extractDiffText({ patch: "-a\n+b" }), "-a\n+b");
  });

  it("returns empty for unusable shapes", () => {
    assert.equal(extractDiffText(null), "");
    assert.equal(extractDiffText({ nope: 1 }), "");
    assert.equal(extractDiffText(42), "");
  });
});

describe("parseUnifiedDiff", () => {
  const hunks = parseUnifiedDiff(SAMPLE);

  it("produces a single hunk with the git preamble skipped", () => {
    assert.equal(hunks.length, 1);
    assert.match(hunks[0].header, /^@@ -1,4 \+1,5 @@$/);
  });

  it("classifies add / del / context lines and strips diff markers", () => {
    assert.deepEqual(
      hunks[0].lines.map((l) => l.type),
      ["context", "del", "add", "add", "context"]
    );
    assert.deepEqual(
      hunks[0].lines.map((l) => l.text),
      [
        "context line",
        "removed line",
        "added line",
        "added line 2",
        "still context",
      ]
    );
  });

  it("ignores the no-newline-at-eof marker", () => {
    const flat = hunks[0].lines.flatMap((l) => l.text);
    assert.ok(!flat.some((t) => t.includes("No newline")));
  });

  it("parses multiple hunks and rename metadata", () => {
    const text = [
      "diff --git a/x.md b/y.md",
      "similarity index 90%",
      "rename from x.md",
      "rename to y.md",
      "@@ -1 +1 @@",
      "-old",
      "+new",
      "@@ -10 +10 @@",
      " tail",
    ].join("\n");
    const parsed = parseUnifiedDiff(text);
    assert.equal(parsed.length, 2);
    assert.equal(parsed[0].lines.length, 2);
    assert.deepEqual(
      parsed[1].lines.map((l) => [l.type, l.text]),
      [["context", "tail"]]
    );
  });

  it("keeps genuinely blank context lines but drops the trailing artifact", () => {
    const parsed = parseUnifiedDiff("@@ -1 +1 @@\n \n+a\n");
    assert.equal(parsed[0].lines.length, 2);
    assert.deepEqual(
      parsed[0].lines.map((l) => l.type),
      ["context", "add"]
    );
  });

  it("returns no hunks for empty input", () => {
    assert.deepEqual(parseUnifiedDiff(""), []);
    assert.deepEqual(parseUnifiedDiff(null), []);
  });
});

describe("diffStats", () => {
  it("counts added and removed lines", () => {
    assert.deepEqual(diffStats(parseUnifiedDiff(SAMPLE)), { add: 2, del: 1 });
  });

  it("tolerates missing hunks", () => {
    assert.deepEqual(diffStats(null), { add: 0, del: 0 });
  });
});
