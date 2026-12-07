# Coding Standard

> **Before editing:** Review [`documentation-standard.md`](documentation-standard.md).

**Created:** 2026-10-27  
**Last reviewed:** 2026-10-27

Rules for names, one implementation per behavior, unused code, tests, pinned toolchains, and the CI gates that keep those properties. Audience: authors of frontend, backend, API, mobile, smart-contract, and agent code. Operational configuration, log shape, tier words, and GHCR deploy permissions stay in the standards linked below.

**Related:** [`vocabulary-standard.md`](vocabulary-standard.md) (one term per concept), [`configuration-standard.md`](configuration-standard.md) (how settings are loaded and shown), [`logging-standard.md`](logging-standard.md) (cause fields and verbosity), [`allowed-fallback-standard.md`](allowed-fallback-standard.md) (the only allowed overlapping paths), [`test-constitution.md`](test-constitution.md) (additional deployment-time API suite), [`cicd-deployment-standard.md`](cicd-deployment-standard.md#supply-chain-and-workflow-gates) (action pins, audit, image scan, PR verification).

New code complies in the same change. When you touch existing code, bring that code into compliance in the same change. Record a whole-repository gap in the service root `TODO.md`. Cross-service adoption is item **12** in [`planned-improvements.md`](planned-improvements.md).

---

## Names

Names use the registered term for the concept ([`vocabulary-standard.md`](vocabulary-standard.md)) and state what the caller gets.

| Kind | Shape | Example already used in these standards |
| --- | --- | --- |
| Function or method | Verb or verb phrase | `validateConfig`, `sendError`, `loadPrimaryNearCredentials` |
| Boolean, predicate, flag | Reads as a question or state | `WEBHOOK_TEST_ENABLED` |
| Constant | `SCREAMING_SNAKE_CASE` | `LOG_LEVEL`, `NEAR_CONTRACT_ID` |
| Type, component, or screen | Noun phrase | Use the vocabulary term. This repo does not register one shared type name |
| Correlation id | `requestId` | Logs and API error bodies |

- Match the tier words `development` and `main` in identifiers. The words `production`, `prod`, and `live` are not tier names.
- Abbreviations stay limited to terms the standards already use: `API`, `HOLA`, `Id` (as in `requestId`), `JWT`, `RPC`, `SDK`, `URI`, `URL`.
- A name is long enough to distinguish the behavior from its neighbors. Loop indexes may be `i`. Coordinates may be short.
- Encode the value in the name (`userObj`, `dataArray`, `configStr`) only when the domain word itself needs that distinction.

---

## One implementation

One essential behavior has one implementation inside a repository.

Essential behavior means the same outcome for the same inputs. Two copies that differ only by caller, log text, argument order, or a thin wrapper are the same behavior.

1. Search the repository for that outcome before adding a function, method, or contract entry point.
2. Extend the existing implementation. Pass the real difference as an argument.
3. Put shared behavior in one module that frontend, backend, API, mobile, and contract code call. A second copy in the same repository is a gap.
4. Two mechanisms may produce one outcome only when [`allowed-fallback-standard.md`](allowed-fallback-standard.md) allows them and they are mutually exclusive: at most one runs in a given context, and taking it is logged.
5. Generated output (for example `METHOD_PERMISSION_MAP` from swagger) is the generator’s result. Edit the generator input, not a handwritten twin.

---

## Unused code

Remove code that nothing runs.

- Delete functions, methods, constants, files, and exports that production code, tests, scripts, and documented external consumers do not call.
- Keep a public package export that another repository imports. Name that consumer in the export’s doc comment or in the service `README.md`.
- When a flag is off on both `development` and `main` and no caller sets it, remove the flag and the branch that reads it in the same change.
- Unused direct npm dependencies follow [Unused direct dependencies](cicd-deployment-standard.md#unused-direct-dependencies). This section covers source. That section covers image contents.

---

## Tests

Every essential behavior has tests for the outcomes a caller can observe.

An outcome is a distinct result: a return value, a state change, an error code, an emitted event, or a rejected transaction. Include the failure outcomes the caller can see (invalid input, denied auth, unavailable dependency).

- The test fails when that outcome changes.
- Assert the outcome. Keep the production steps in the implementation.
- Test code calls the behavior. It does not reimplement it.
- Replace a boundary the test is not about (clock, network, chain RPC) with a stand-in. The behavior under test runs for real.
- APIs also run the deployment-time suite in [`test-constitution.md`](test-constitution.md). That suite does not replace these tests. Its outcomes stay `passed` and `not-passed`.
- A serialized protocol payload (transaction args, ABI, signed bytes) keeps a golden file of the expected bytes or canonical JSON. The test fails when the encoding drifts. Refresh the golden file only with the repository’s explicit write flag, and review that diff. **Reference (mintserver-idc):** `npm run test:mint-args-golden` runs `scripts/verify-mint-args-golden.mjs` against `src/wallets/fixtures/`. CI uses the check path, not `--write`.
- When the repository defines a lint or typecheck task, CI runs it and fails on violations. **Reference (openclaw-identyclaw-a2a-plugin):** `ci.yml` runs `bun run check` and `bun run typecheck`. Pin the `uses:` lines in that workflow to commit SHAs when it is next edited ([pin rule](cicd-deployment-standard.md#pin-third-party-actions)).

This repository does not set a universal coverage percentage. No single floor is proven across frontend, mobile, and contract repositories. A repository that already runs a coverage tool records its floor in that repository and keeps the floor. The A2A plugin runs `bun test --coverage`; that command is the reference for recording a floor, not a percentage to copy. A repository without a floor records that gap in root `TODO.md` (planned improvement **12**) and still tests each outcome above.

---

## Pinned build inputs

The lockfile and toolchain file are the build. CI installs from them and does not resolve a newer tree.

| Surface | Commit these | CI install | Reference on this host |
| --- | --- | --- | --- |
| Node API, frontend, backend | `package-lock.json` | `npm ci`. `node-version` matches the image patch in [`cicd-deployment-standard.md`](cicd-deployment-standard.md#pin-third-party-actions) | SignPortal `setup-node` `22.23.4` |
| Bun library or plugin | the Bun lockfile | `bun install --frozen-lockfile` | `openclaw-identyclaw-a2a-plugin` `ci.yml` |
| NEAR contract | `rust-toolchain.toml` (channel, components, `wasm32-unknown-unknown`) and `Cargo.lock` | the toolchain file’s channel | `mintcontract-idc` channel `1.86.0` |
| Rust service or workspace | `rust-toolchain.toml` (channel, `clippy`, `rustfmt`) and `Cargo.lock` | the toolchain file’s channel | `ironclaw-agents` channel `1.98.0` |

A contract repository documents one build command and uses that command in CI and in the deploy script. `mintcontract-idc` still has more than one build path (`cargo near build non-reproducible-wasm` in `deploy.sh` versus other documented commands). That split is a gap in the contract `TODO.md`, not a pattern to copy. The toolchain file and `Cargo.lock` are the pattern to copy.

---

## Deterministic test process

The default CI test job is repeatable on a clean runner.

- Set `TZ=UTC` and `LANG=C.UTF-8` on that job so date and number formatting stays on one locale. **Reference (ironclaw-agents):** the `env` block in `.github/workflows/code_style.yml`.
- Point host credential stores at a stand-in for the whole job. **Reference (ironclaw-agents):** `IRONCLAW_DISABLE_OS_KEYCHAIN=1` in that same block. Clock, network, and chain RPC still use the stand-in in [Tests](#tests).
- Keep a live network, chain, or second product in its own job. The default command runs the in-process suites. **Reference (openclaw-identyclaw-a2a-plugin):** `bun test` is the default; `.github/workflows/e2e-pr.yml` sets `RUN_E2E=1` and names the `e2e-manual` environment, which has a required reviewer. **Reference (openclaw-agents):** `.github/workflows/test-unit.yml` runs `node scripts/test-unit-all.mjs`.
- A Rust test that changes process environment takes the process env lock and restores the previous values before it returns. **Reference (ironclaw-agents):** `scripts/ci/check-hermetic-env.sh` accepts `lock_env`, `lock_runtime_env`, `ENV_MUTEX`, or `EnvGuard` in the same function. A startup shim that runs before any thread exists carries `// env-hermetic: <reason>` on the mutating line.

---

## Rust quality gates

CI installs the channel in `rust-toolchain.toml` and runs these gates on that channel. **Reference (ironclaw-agents):** channel `1.98.0`, components `clippy` and `rustfmt`. A NEAR contract keeps the channel in [Pinned build inputs](#pinned-build-inputs) and adopts the same three commands.

| Gate | Command | CI fails when |
| --- | --- | --- |
| Format | `cargo fmt --all -- --check` | Formatting differs |
| Clippy | `cargo clippy --all --all-targets -- -D warnings`, and the same command with `--all-features` | Clippy reports a warning |
| Dependencies | `cargo deny check` | Advisories, bans, licenses, or sources fail |

**Reference (ironclaw-agents):** `.github/workflows/code_style.yml` jobs `fast-checks` and `clippy`. The deny step uses `EmbarkStudios/cargo-deny-action@3c6349835b2b7b196a839186cb8b78e02f7b5f25` (`v2`). `deny.toml` sets `yanked = "deny"`, `wildcards = "deny"`, `unknown-registry = "deny"`, `unknown-git = "deny"`, and an explicit `licenses.allow` list. `multiple-versions` stays `warn`. Each `ignore` entry names the advisory id, why this repository is unaffected, and which change removes the exception.

A large workspace may run clippy on the packages a pull request touches. A push to the default branch runs the full clippy matrix in the table. **Reference (ironclaw-agents):** `scripts/ci/changed_workspace_packages.py` sets `clippy_scope`; the push path sets `full`.

Production Rust added in a change has no `.unwrap(`, `.expect(`, `panic!`, `unreachable!`, `unimplemented!`, `todo!`, or `assert!`. Test code may use them. Existing production call sites stay listed in a baseline file, and CI fails when the diff adds one. **Reference (ironclaw-agents):** `scripts/check_no_panics.py` (`--base`, `--head`, and `--reborn-baseline`).

Every `include_str!("...")` path exists in the tree and is copied into each Dockerfile that compiles that crate. **Reference (ironclaw-agents):** `scripts/ci/check-include-str-paths.sh`.

A dependency that runs in-process and can read secrets uses an exact requirement (`=x.y.z`), `default-features = false`, and an explicit feature list. A test fails when the locked version, `.crate` checksum, registry source, or resolved feature set changes. The Dependabot config ignores that crate so a bump edits the manifest and the test in one change. **Reference (ironclaw-agents):** `crates/app/ironclaw_architecture_tests/tests/reborn_linked_device_supply_chain_pin.rs` and the `grammers-*` ignore in `.github/dependabot.yml`.

A committed WebAssembly artifact whose bytes differ across honest rebuilds records a digest of the source tree that produced it. CI fails when that source digest changes and the record does not. Run the script’s `--update` after the documented rebuild, and commit the new artifact in the same change. **Reference (ironclaw-agents):** `scripts/ci/check-wasm-artifact-freshness.py` (verify, then `--update`). When the contract build is reproducible, CI compares the committed bytes to a fresh run of the command in [Pinned build inputs](#pinned-build-inputs).

---

## TypeScript and published packages

A TypeScript repository sets `strict`, `verbatimModuleSyntax`, `isolatedModules`, and `forceConsistentCasingInFileNames`. **Reference (openclaw-identyclaw-a2a-plugin):** `tsconfig.json`.

That repository defines `check` (`biome check .`) and `typecheck` (`tsc --noEmit`). CI runs both. **Reference (openclaw-identyclaw-a2a-plugin):** `biome.json` (`$schema` `https://biomejs.dev/schemas/1.9.0/schema.json`, `linter.rules.recommended`) and the `lint` and `typecheck` jobs cited under [Tests](#tests).

A package other repositories install has a dry-run pack check in CI. The plugin manifest version equals `package.json` `version`. The pack listing includes the install entry files and excludes `src/` and `tests/`. **Reference (openclaw-identyclaw-a2a-plugin):** `npm run prepare:publish` runs `scripts/verify-pack.mjs` (`npm pack --dry-run --ignore-scripts`). Required listing entries: `dist/index.js`, `openclaw.plugin.json`, `package.json`, `README.md`, `LICENSE`.

A library publish job selects Node with `node-version-file: .nvmrc`. **Reference (openclaw-identyclaw-a2a-plugin):** the `prepare-publish` job and `.nvmrc` (`24`). An image-producing repository keeps the image patch in [Pinned build inputs](#pinned-build-inputs).

---

## Code workflow gates

A workflow that lints, typechecks, or tests sets a read-only token and a job timeout. Image publish and SSH deploy keep the permissions in [`cicd-deployment-standard.md`](cicd-deployment-standard.md#supply-chain-and-workflow-gates).

```yaml
permissions:
  contents: read
```

The checkout step sets `persist-credentials: false`. Each job sets `timeout-minutes`. **Reference (ironclaw-agents):** `.github/workflows/history-check.yml` uses 10 minutes and checkout `3d3c42e5aac5ba805825da76410c181273ba90b1`; `code_style.yml` job `fast-checks` uses 30 minutes and `persist-credentials: false`. **Reference (openclaw-identyclaw-a2a-plugin):** `e2e-pr.yml` uses `contents: read` and 15 minutes.

`git ls-files -ci --exclude-standard` is empty. **Reference (ironclaw-agents):** the step “Reject tracked files that match .gitignore” in `code_style.yml`.

A pull request into the default branch shares an ancestor with that branch. Check out `github.event.pull_request.head.sha` with `fetch-depth: 0`, fetch the default branch, and require `git merge-base` to print a commit. **Reference (ironclaw-agents):** `.github/workflows/history-check.yml`.

Action SHA pins, and the weekly Dependabot update that refreshes them, stay in [`cicd-deployment-standard.md`](cicd-deployment-standard.md#pin-third-party-actions).

---

## Review checklist

- New identifiers use the vocabulary term and the shape table in this standard.
- The change extends an existing implementation when the outcome already exists.
- Unused functions, constants, files, and exports introduced or discovered in the touched area are removed.
- Each new or changed outcome has a test that fails when the outcome changes. Serialized protocol changes update the golden file in the same change.
- A defined lint or typecheck task runs in CI. TypeScript changes keep the compiler flags and Biome check in [TypeScript and published packages](#typescript-and-published-packages).
- The default test job sets `TZ` and `LANG`, and leaves live network, chain, and host keychain calls in a separate job ([Deterministic test process](#deterministic-test-process)).
- Rust changes pass fmt, clippy `-D warnings`, and `cargo deny check` ([Rust quality gates](#rust-quality-gates)).
- Lockfiles and toolchain files stay pinned as in [Pinned build inputs](#pinned-build-inputs). A published package’s dry-run pack listing matches its required files.
- Lint and test workflows set `contents: read`, `persist-credentials: false`, and `timeout-minutes`. The pull request shares history with the default branch, and no tracked path matches `.gitignore`.
- API changes that affect deployed behavior also satisfy [`test-constitution.md`](test-constitution.md) when that suite covers the route.
