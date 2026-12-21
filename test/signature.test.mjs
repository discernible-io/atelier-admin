import assert from "node:assert/strict";
import path from "node:path";
import { describe, it } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

async function load(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

describe("signature status", () => {
  it("maps attested/verified to unsigned, signed, and failed", async () => {
    const { signatureStatus } = await load("src/utils/signature.js");
    assert.equal(signatureStatus({ attested: false }), "unsigned");
    assert.equal(
      signatureStatus({ attested: true, verified: true }),
      "signed"
    );
    assert.equal(
      signatureStatus({ attested: true, verified: false }),
      "failed"
    );
    assert.equal(signatureStatus({ attested: true }), "failed");
  });

  it("treats missing attested as a contract miss and renders Unsigned", async () => {
    const { signatureStatus, feedAttestedStatus } = await load(
      "src/utils/signature.js"
    );
    assert.equal(signatureStatus({ who: "alice" }, { surface: "test" }), "unsigned");
    assert.equal(signatureStatus(null, { surface: "test" }), "unsigned");
    assert.equal(feedAttestedStatus({ piece: "x" }, { surface: "feed" }), "unsigned");
    assert.equal(feedAttestedStatus({ attested: true }), "signed");
    assert.equal(feedAttestedStatus({ attested: false }), "unsigned");
  });

  it("keeps a verified chip Signed when the offline API-challenge reason is present", async () => {
    const { signatureStatus, signatureChipLabel } = await load(
      "src/utils/signature.js"
    );
    const record = {
      attested: true,
      verified: true,
      reasons: [
        "apiChallenge present but apiPublicKey not supplied — challenge not verified offline",
      ],
    };
    assert.equal(signatureStatus(record), "signed");
    assert.equal(signatureChipLabel("signed"), "Signed");
    assert.equal(signatureChipLabel("failed"), "Signature failed");
    assert.equal(signatureChipLabel("unsigned"), "Unsigned");
  });

  it("joins attestations on sha, never on type", async () => {
    const { joinHistoryAttestation } = await load("src/utils/signature.js");
    const commit = {
      sha: "abc123",
      type: "patch",
      actor: "git-actor",
      attested: true,
    };
    const wrongTypeMatch = {
      seq: "other",
      type: "patch",
      attested: true,
      who: "signer",
      verified: true,
    };
    assert.equal(
      joinHistoryAttestation(commit, wrongTypeMatch).who,
      undefined
    );
    const joined = joinHistoryAttestation(commit, {
      seq: "abc123",
      type: "M",
      by: "git-actor",
      attested: true,
      who: "rodit-signer",
      claimType: "authorship",
      verified: true,
      reasons: ["ok"],
    });
    assert.equal(joined.who, "rodit-signer");
    assert.equal(joined.verified, true);
    assert.equal(joined.type, "patch");
    assert.equal(joined.actor, "git-actor");
  });
});
