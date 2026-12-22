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

describe("filesign request hash", () => {
  const request =
    '{"base_sha":"5b4d72d43abf0d07cf30714d208314c3a907bc42","op":"event","type":"complete"}';
  const expected =
    "82128c3e78485ec23ab857961035a866342134abb43dd23f8fc977fd47875246";

  it("hashes filesign.request to the envelope sha256", async () => {
    const { filesignRequestHash, filesignEnvelopeHash, filesignHashesMatch } =
      await load("src/utils/signature.js");
    const pkg = {
      envelope: { hashAlg: "sha256", hash: expected },
      agentSig: "sig",
      publicKey: "pub",
      request,
    };
    const computed = await filesignRequestHash(pkg);
    assert.equal(computed, expected);
    assert.equal(filesignEnvelopeHash(pkg), expected);
    assert.equal(filesignHashesMatch(computed, pkg.envelope.hash), true);
  });

  it("reports a mismatch when the envelope hash differs", async () => {
    const { filesignRequestHash, filesignHashesMatch, normalizeFilesignHash } =
      await load("src/utils/signature.js");
    const computed = await filesignRequestHash({ request });
    assert.equal(
      filesignHashesMatch(computed, "sha256:" + expected),
      true
    );
    assert.equal(normalizeFilesignHash("SHA256:" + expected), expected);
    assert.equal(filesignHashesMatch(computed, "0".repeat(64)), false);
    assert.equal(filesignHashesMatch("", expected), false);
  });

  it("returns an empty hash when request is missing", async () => {
    const { filesignRequestHash } = await load("src/utils/signature.js");
    assert.equal(await filesignRequestHash(null), "");
    assert.equal(await filesignRequestHash({ request: "" }), "");
  });
});
