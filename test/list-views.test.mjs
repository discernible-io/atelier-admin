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
        kind: "work",
        status: "Open",
        owner_set: true,
        due_date_set: true,
        peer_card: false,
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
  });

  it("sends q, scope, and due range to the gate", async () => {
    const { LIST_VIEWS, buildListPiecesParams } = await load(
      "src/utils/listViews.js"
    );
    assert.deepEqual(
      buildListPiecesParams(LIST_VIEWS.documents, {
        filters: {
          q: "record 1",
          scope: "Company",
          due_after: "2026-01-01",
          due_before: "2026-12-31",
        },
      }),
      {
        sort: "due_date",
        order: "asc",
        status: "Closed",
        close_reason: "Authoritative",
        q: "record 1",
        scope: "Company",
        due_after: "2026-01-01",
        due_before: "2026-12-31",
      }
    );
  });

  it("expands graveyard into one query per close_reason", async () => {
    const { LIST_VIEWS, buildListPiecesParams, listQueriesForView } = await load(
      "src/utils/listViews.js"
    );
    const params = buildListPiecesParams(LIST_VIEWS.graveyard, {});
    assert.deepEqual(
      listQueriesForView(LIST_VIEWS.graveyard, params).map((q) => q.close_reason),
      ["Success", "Abandoned", "Duplicated"]
    );
    assert.equal(
      listQueriesForView(
        LIST_VIEWS.graveyard,
        buildListPiecesParams(LIST_VIEWS.graveyard, {
          filters: { close_reason: "Abandoned" },
        })
      ).length,
      1
    );
  });
});

describe("peer card flag", () => {
  it("reads the persisted peer_card boolean", async () => {
    const { isPeerCard } = await load("src/utils/peerCard.js");
    assert.equal(isPeerCard({ peer_card: true, id: "alice-lint-swipe" }), true);
    assert.equal(isPeerCard({ peer_card: false, id: "alice-lint-swipe" }), false);
    assert.equal(isPeerCard({ id: "alice-lint-swipe", owner: "alice" }), false);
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
    assert.equal(toQuery({ q: "atelier", scope: "Company" }), "?q=atelier&scope=Company");
  });
});

describe("vendored atelier OpenAPI", () => {
  it("includes /v1/batch and list paths from atelier", () => {
    const swagger = JSON.parse(
      readFileSync(path.join(root, "api-docs/target-swagger.json"), "utf8")
    );
    assert.ok(swagger.paths["/v1/batch"]);
    assert.ok(swagger.paths["/v1/pieces"]);
    assert.equal(swagger.info["x-skill"].version, "4.0.12");
  });

  it("lists with beneficiary, peer_card, q, and owner/due set filters", () => {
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
    assert.ok(byName.q);
    assert.ok(byName.scope_set);
    assert.ok(byName.due_before);
    assert.ok(byName.due_after);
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
    assert.ok(swagger.paths["/v1/feed"]);
    assert.ok(swagger.paths["/v1/feed/watches"]);
    assert.ok(swagger.paths["/v1/workflow/drift"]);
    assert.ok(swagger.paths["/v1/skill/changelog"]);
    assert.ok(schemas.HistoryResponse.properties.next_before);
    const commit = schemas.HistoryCommit;
    assert.ok(commit.required.includes("attested"));
    assert.ok(
      commit.properties.sha &&
        commit.properties.actor &&
        commit.properties.type &&
        commit.properties.changed_fields &&
        commit.properties.attested
    );
    assert.ok(commit.properties.who);
    assert.ok(commit.properties.claimType);
    assert.ok(commit.properties.claimStatement);
    assert.ok(commit.properties.verified);
    assert.ok(commit.properties.reasons);
    assert.ok(swagger.paths["/v1/pieces/{id}/attestations"]);
    assert.ok(schemas.FeedEvent.required.includes("attested"));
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

describe("team roster parsing", () => {
  it("reads member lines from Links", async () => {
    const { teamMembersFromLinks } = await load("src/utils/markdown.js");
    assert.deepEqual(
      teamMembersFromLinks("- member: alice\n- webhook: https://example.test\n- member: bob\n"),
      ["alice", "bob"]
    );
  });
});
