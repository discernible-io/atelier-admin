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
        peer_card: false,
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

  it("keeps a summary list sort off the gate query", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );
    assert.deepEqual(
      buildListPiecesParams(LIST_VIEWS.documents, {
        sort: "summary",
        order: "desc",
      }),
      {
        sort: "due_date",
        order: "asc",
        status: "Closed",
        close_reason: "Authoritative",
      }
    );
  });

  it("maps directory to peer_card=true&status=Open", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );
    assert.deepEqual(buildListPiecesParams(LIST_VIEWS.directory, {}), {
      sort: "due_date",
      order: "asc",
      peer_card: true,
      status: "Open",
    });
    assert.equal(LIST_VIEWS.directory.predicateAlways, true);
    assert.equal(
      LIST_VIEWS.directory.predicate({ id: "alice-lint-swipe", owner: "alice" }),
      true
    );
  });

  it("maps teams to kind=team and optional Open/Closed status", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );
    assert.deepEqual(buildListPiecesParams(LIST_VIEWS.teams, {}), {
      sort: "due_date",
      order: "asc",
      kind: "team",
    });
    assert.deepEqual(
      buildListPiecesParams(LIST_VIEWS.teams, { filters: { status: "Open" } }),
      {
        sort: "due_date",
        order: "asc",
        kind: "team",
        status: "Open",
      }
    );
  });
});

describe("pieces toQuery", () => {
  it("encodes booleans and allow-empty owner", async () => {
    const { toQuery } = await load("src/utils/piecesQuery.js");
    assert.equal(
      toQuery({ status: "Open", owner_set: true, due_date_set: false }),
      "?status=Open&owner_set=true&due_date_set=false"
    );
    assert.equal(
      toQuery({ peer_card: true, status: "Open" }),
      "?peer_card=true&status=Open"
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
    assert.equal(swagger.info["x-skill"].version, "4.0.13");
  });

  it("lists with beneficiary, peer_card, and owner/due set filters", () => {
    const swagger = JSON.parse(
      readFileSync(path.join(root, "api-docs/target-swagger.json"), "utf8")
    );
    const params = swagger.paths["/v1/pieces"].get.parameters;
    const byName = Object.fromEntries(params.map((p) => [p.name, p]));
    assert.ok(byName.beneficiary);
    assert.equal(byName.user, undefined);
    assert.ok(byName.time);
    assert.ok(byName.time_set);
    assert.ok(byName.peer_card);
    assert.ok(byName.owner_set);
    assert.ok(byName.due_date_set);
    assert.ok(
      byName.sort.schema.enum.includes("beneficiary") &&
        !byName.sort.schema.enum.includes("user")
    );
    assert.ok(swagger.components.schemas.Document.properties.beneficiary);
    assert.equal(
      swagger.components.schemas.Document.properties.user,
      undefined
    );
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
    assert.ok(commit.filesign);
    assert.ok(schemas.FilesignPackage.properties.request);
    assert.ok(swagger.paths["/v1/pieces/{id}/attestations"]);
  });
});

describe("team roster parsing", () => {
  it("reads member lines from Links", async () => {
    const { teamMembersFromLinks } = await load("src/utils/markdown.js");
    assert.deepEqual(
      teamMembersFromLinks("- member: alice\n- webhook: https://example.test\n- member: bob\n"),
      ["alice", "bob"]
    );
  });
});

describe("beneficiary field helpers", () => {
  it("prefers beneficiary over legacy user", async () => {
    const { beneficiaryOf, ownerLabel } = await load("src/utils/format.js");
    assert.equal(beneficiaryOf({ beneficiary: "nick" }), "nick");
    assert.equal(beneficiaryOf({ user: "legacy" }), "legacy");
    assert.equal(
      beneficiaryOf({ beneficiary: "nick", user: "legacy" }),
      "nick"
    );
    assert.equal(ownerLabel({ owner: "alice", beneficiary: "nick" }), "alice · nick");
  });
});
