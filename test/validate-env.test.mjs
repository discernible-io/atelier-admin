import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { describe, it } from "node:test";
import { fileURLToPath } from "node:url";
import path from "node:path";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

describe("validate-env-files", () => {
  it("exits 0 for committed public env files", () => {
    const result = spawnSync(
      process.execPath,
      ["scripts/validate-env-files.mjs"],
      { cwd: repoRoot, encoding: "utf8" }
    );
    assert.equal(result.status, 0, result.stderr || result.stdout);
  });
});
