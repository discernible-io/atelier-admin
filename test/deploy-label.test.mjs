import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("deploy label", () => {
  it("REACT_APP_DEPLOY_LABEL in .env.main is @main", () => {
    const envMain = readFileSync(path.join(repoRoot, ".env.main"), "utf8");
    const match = envMain.match(/^REACT_APP_DEPLOY_LABEL=(.*)$/m);
    assert.ok(match, "REACT_APP_DEPLOY_LABEL missing from .env.main");
    assert.equal(match[1].replace(/^["']|["']$/g, ""), "@main");
  });
});
