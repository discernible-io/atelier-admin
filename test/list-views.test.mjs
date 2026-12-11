import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

describe("list view presets", () => {
  it("maps tasks/backlog to owner_set and due_date_set gate filters", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );

    assert.deepEqual(
      buildListPiecesParams(LIST_VIEWS.tasks, {
        sort: "due_date",
        order: "asc",
        filters: { owner: "alice", kind: "work" },
      }),
      {
        sort: "due_date",
        order: "asc",
        status: "Open",
        owner_set: true,
        due_date_set: true,
        kind: "work",
      }
    );

    assert.deepEqual(
      buildListPiecesParams(LIST_VIEWS.backlog, {
        filters: { owner: "alice", team: "atelier" },
      }),
      {
        sort: "due_date",
        order: "asc",
        status: "Open",
        owner_set: false,
        team: "atelier",
      }
    );
  });

  it("keeps documents on Closed + Authoritative", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );
    assert.deepEqual(buildListPiecesParams(LIST_VIEWS.documents, {}), {
      sort: "due_date",
      order: "asc",
      status: "Closed",
      close_reason: "Authoritative",
    });
  });
});

describe("pieces toQuery", () => {
  it("encodes booleans and allow-empty owner", async () => {
    const { toQuery } = await load("src/utils/piecesQuery.js");
    assert.equal(
      toQuery({ status: "Open", owner_set: true, due_date_set: false }),
      "?status=Open&owner_set=true&due_date_set=false"
    );
    assert.equal(toQuery({ status: "Open", owner: "" }), "?status=Open&owner=");
    assert.equal(toQuery({ status: "Open", summary: "" }), "?status=Open");
  });
});

describe("vendored atelier OpenAPI", () => {
  it("includes /v1/batch and list paths from atelier", () => {
    const swagger = JSON.parse(
      readFileSync(path.join(root, "api-docs/target-swagger.json"), "utf8")
    );
    assert.ok(swagger.paths["/v1/batch"]);
    assert.ok(swagger.paths["/v1/pieces"]);
    assert.equal(swagger.info["x-skill"].version, "1.6.2");
  });

  it("exposes the typed history surface the timeline view is built on", () => {
    const swagger = JSON.parse(
      readFileSync(path.join(root, "api-docs/target-swagger.json"), "utf8")
    );
    const schemas = swagger.components.schemas;
    assert.ok(swagger.paths["/v1/pieces/{id}/history"]);
    assert.ok(swagger.paths["/v1/pieces/{id}/diff"]);
    assert.ok(schemas.HistoryResponse.properties.next_before);
    const commit = schemas.HistoryCommit.properties;
    assert.ok(commit.sha && commit.actor && commit.type && commit.changed_fields);
  });
});
