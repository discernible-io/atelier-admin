import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

describe("docs list summary sort", () => {
  it("uses the first summary line and treats blanks as empty", async () => {
    const { summarySortKey } = await load("src/utils/docsListSort.js");
    assert.equal(
      summarySortKey({ summary: "  Ship login\nMore notes" }),
      "Ship login"
    );
    assert.equal(summarySortKey({ summary: "   " }), "");
    assert.equal(summarySortKey({}), "");
  });

  it("orders summaries alphabetically and keeps blanks last", async () => {
    const { sortPiecesBySummary } = await load("src/utils/docsListSort.js");
    const pieces = [
      { id: "c", summary: "zeta" },
      { id: "blank", summary: "" },
      { id: "a", summary: "Alpha task" },
      { id: "b", summary: "beta" },
    ];

    assert.deepEqual(
      sortPiecesBySummary(pieces, "asc").map((doc) => doc.id),
      ["a", "b", "c", "blank"]
    );
    assert.deepEqual(
      sortPiecesBySummary(pieces, "desc").map((doc) => doc.id),
      ["c", "b", "a", "blank"]
    );
  });

  it("maps a summary sort to the default gate sort", async () => {
    const { gateListOrder, gateListSort, isClientListSort } = await load(
      "src/utils/docsListSort.js"
    );
    assert.equal(isClientListSort("summary"), true);
    assert.equal(isClientListSort("due_date"), false);
    assert.equal(gateListSort("summary"), "due_date");
    assert.equal(gateListSort("owner"), "owner");
    assert.equal(gateListOrder("summary", "desc"), "asc");
    assert.equal(gateListOrder("owner", "desc"), "desc");
  });
});
