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
    const { signatureStatus } = await load("src/utils/signature.js");
    assert.equal(signatureStatus({ who: "alice" }, { surface: "test" }), "unsigned");
    assert.equal(signatureStatus(null, { surface: "test" }), "unsigned");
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
});

describe("filesign paste package", () => {
  it("serializes the stored trailer package for independent verification", async () => {
    const { filesignPackage, filesignPasteJson } = await load(
      "src/utils/signature.js"
    );
    const record = {
      attested: true,
      verified: true,
      filesign: {
        envelope: { hash: "abc", claim: { type: "approval" } },
        agentSig: "sig",
        publicKey: "pub",
        request: '{"op":"event"}',
      },
    };
    const pkg = filesignPackage(record);
    assert.equal(pkg.request, '{"op":"event"}');
    const pasted = JSON.parse(filesignPasteJson(pkg));
    assert.deepEqual(Object.keys(pasted), [
      "envelope",
      "agentSig",
      "publicKey",
      "request",
    ]);
    assert.equal(pasted.request, '{"op":"event"}');
  });

  it("omits a paste package when the trailer export is missing", async () => {
    const { filesignPackage, filesignPasteJson } = await load(
      "src/utils/signature.js"
    );
    assert.equal(filesignPackage({ attested: true, verified: true }), null);
    assert.equal(filesignPackage({ filesign: { envelope: {} } }), null);
    assert.equal(filesignPasteJson(null), "");
  });
});
