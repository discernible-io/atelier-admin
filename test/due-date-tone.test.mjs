import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

describe("dueDateTone", () => {
  const today = new Date(2026, 2, 12); // 2026-03-12 local

  it("parses YYYY-MM-DD and counts calendar days", async () => {
    const { parseDueDate, daysUntilDue } = await load("src/utils/dueDateTone.js");
    assert.equal(parseDueDate("2026-03-12").getDate(), 12);
    assert.equal(daysUntilDue("2026-03-11", today), -1);
    assert.equal(daysUntilDue("2026-03-12", today), 0);
    assert.equal(daysUntilDue("2026-03-19", today), 7);
    assert.equal(daysUntilDue("bad", today), null);
  });

  it("colors Tasks urgency buckets and green grades", async () => {
    const { tasksDueBackground, dueDateRowStyle } = await load(
      "src/utils/dueDateTone.js"
    );

    assert.equal(tasksDueBackground(-3), "rgb(239, 154, 154)");
    assert.equal(tasksDueBackground(0), "rgb(255, 183, 77)");
    assert.equal(tasksDueBackground(7), "rgb(255, 241, 118)");

    const near = tasksDueBackground(14);
    const far = tasksDueBackground(180);
    assert.match(near, /^rgb\(/);
    assert.match(far, /^rgb\(/);
    assert.notEqual(near, far);

    assert.deepEqual(dueDateRowStyle("backlog", "2026-03-01", today), {});
    assert.deepEqual(dueDateRowStyle("graveyard", "2026-03-01", today), {});
    assert.ok(dueDateRowStyle("tasks", "2026-03-01", today).backgroundColor);
  });

  it("colors Documents blue with lightest for present/overdue", async () => {
    const { documentsDueBackground, dueDateRowStyle } = await load(
      "src/utils/dueDateTone.js"
    );

    const overdue = documentsDueBackground(-10);
    const present = documentsDueBackground(0);
    const near = documentsDueBackground(14);
    const far = documentsDueBackground(180);

    assert.equal(overdue, present);
    assert.equal(overdue, "rgb(227, 240, 248)");
    assert.notEqual(near, far);
    assert.ok(dueDateRowStyle("documents", "2026-03-12", today).backgroundColor);
  });

  it("gives team/workflow fixed row classes that override due tones", async () => {
    const { kindRowClass, docsRowPresentation } = await load(
      "src/utils/dueDateTone.js"
    );

    assert.equal(kindRowClass("team"), "docs-row--team");
    assert.equal(kindRowClass("workflow"), "docs-row--workflow");
    assert.equal(kindRowClass("work"), "");

    const team = docsRowPresentation("tasks", {
      kind: "team",
      due_date: "2026-03-01",
    }, today);
    assert.equal(team.className, "docs-row docs-row--team");
    assert.deepEqual(team.style, {});

    const work = docsRowPresentation("tasks", {
      kind: "work",
      due_date: "2026-03-01",
    }, today);
    assert.equal(work.className, "docs-row");
    assert.ok(work.style.backgroundColor);
  });
});
