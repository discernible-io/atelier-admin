# Configuration Standard

> **Before editing:** Review [`documentation-standard.md`](documentation-standard.md).

**Created:** 2026-05-16  
**Last reviewed:** 2026-10-27

Internal conventions for how a service loads, prioritizes, validates, and **surfaces configuration in logs** safely. Audience: contributors and operators, not API consumers.

> **How to read this document:** Generic patterns are described first. Concrete values are labelled *Example (…)* or shown as service-relative paths. In **discernible-io/docs**, those paths resolve in the **consuming service repository** (see [`documentation-standard.md`](documentation-standard.md#service-relative-links)).

**Reference implementations** *(consuming service — service-relative paths)*

- Host app: [`src/app.js`](../src/app.js) — `const { config } = require("@rodit/rodit-auth-be")` and `config.get(...)` for `SERVERPORT`, `SERVICE_NAME`, `ENABLE_SIGNROOT`, etc.
- SDK resolution logic: `@rodit/rodit-auth-be` (package; not vendored in this repository)
- Checked-in env files: [`config/development.json`](../config/development.json), [`config/main.json`](../config/main.json), [`config/custom-environment-variables.json`](../config/custom-environment-variables.json)
- Permission map generator: [`scripts/update-permissionsmap.js`](../scripts/update-permissionsmap.js)
- Winston/Loki bootstrap: [`src/app.js`](../src/app.js) (top-level IIFE; `LOG_LEVEL`, `LOKI_URL`, and related keys via `config.get`)

**Related docs:** [`logging-standard.md`](logging-standard.md) — effective `LOG_LEVEL` filtering, transports, and how environment ties to verbosity. [`cicd-deployment-standard.md`](cicd-deployment-standard.md) — how to create host `secrets/secrets.env` and TLS material before CI deploys. [`frontend-branch-env-migration.md`](frontend-branch-env-migration.md) — public build-time env for React/Parcel SPAs (not this `config/` model). [`coding-standard.md`](coding-standard.md) — names and tests for the code that reads configuration.

---

## Portable rules (every surface)

Frontend, backend, API, mobile, and smart-contract projects follow the same control and visibility rules. The Node/Express sections below are the mechanism for a containerized API. Other surfaces use the binding table. They still follow these six rules.

1. **One reader.** One configuration module, or one deploy manifest for a contract, is the only code that reads settings. Call sites ask that module. They do not read environment variables, bundled env files, or transaction arguments on their own.
2. **Written priority.** Record the order next to that module. Use nullish fallback (`??`) when a missing value should fall through. A falsy fallback (`||`) replaces intentional `""`, `0`, and `false`.
3. **Validate before use.** Check required keys, types, and tier-specific values before serving traffic, opening a screen that needs the values, or submitting a transaction. Invalid configuration stops startup or the deploy.
4. **Show the effective configuration.** Log it once at startup or deploy. Each key includes `value` and `source`. `reason` is optional and explains a fallback. Redact secrets (see [Resolved startup snapshot](#resolved-startup-snapshot-required)).
5. **One store per secret.** Client bundles, contract source, and mobile binaries do not contain secrets.
6. **Tier values stay on their tier.** Keys that must differ between `development` and `main` are edited on that tier. A merge does not copy the other tier’s value over them.

`source` is one of:

| `source` | Meaning |
| --- | --- |
| `environment` | Process environment, host `secrets/secrets.env`, or the platform secret store |
| `tier file` | `config/{NODE_ENV}.json`, `.env.development`, `.env.main`, or the tier deploy manifest |
| `sdk default` | SDK `FALLBACK_DEFAULTS` |
| `call default` | Optional `defaultValue` passed by the caller. APIs avoid this path for normal keys |

### Surface binding

| Surface | Where settings live | Proven reference |
| --- | --- | --- |
| **API and Node backend** | This document’s sources, priority, and `config.get` | SignSanctum `src/utils/configLogging.js`; lastcradle-be `src/services/startup-config.service.js` |
| **Frontend SPA** | `.env.development` and `.env.main` per [`frontend-branch-env-migration.md`](frontend-branch-env-migration.md). The build logs the file it copied and each public key and value. | React/Parcel branch env files. Service-local key lists stay in the service’s `docs/frontend-configuration.md` |
| **Mobile** | One non-secret file per tier in the app repository. Secrets stay in the platform secret store. Startup logs the effective public config with `source` per key. | No proven mobile reference in this repo. Record the gap in the app `TODO.md` (planned improvement **15**) |
| **Smart contract** | One deploy manifest per tier listing constructor and init arguments. Signing keys stay in host `secrets/secrets.env`. The deploy log lists each argument with `source`. Toolchain pin: [`coding-standard.md`](coding-standard.md#pinned-build-inputs). | `mintcontract-idc` commits `rust-toolchain.toml` and `Cargo.lock`. A single build command is still a gap in that repo’s `TODO.md` (planned improvement **15**) |

A Node backend that does not serve HTTP uses the API row’s module and files. It does not invent a second resolver.

---

## Frontend SPAs (out of backend `config/` scope)

Browser minting and marketing frontends do **not** use `config/{NODE_ENV}.json` or host `secrets/secrets.env` for SPA settings. Public values are build-time `REACT_APP_*` in `.env.development` / `.env.main`.

| Pattern | Where documented |
| --- | --- |
| Branch env files, Docker allowlist, CI copy | [`frontend-branch-env-migration.md`](frontend-branch-env-migration.md) |
| Service-local addendum (keys, validation, policy URLs) | Example: `mintclient-idc` [`docs/frontend-configuration.md`](../../mintclient-idc/docs/frontend-configuration.md) |

Score SPA env files against [Portable rules](#portable-rules-every-surface) and [`frontend-branch-env-migration.md`](frontend-branch-env-migration.md). Do not flag that pattern as a violation of the Node sources table below. Secrets for SPA sidecars (if any) still stay on the host—never in committed `.env.*`.

---

## Configuration sources

| Source | Role |
| --- | --- |
| **Secrets from host (`secrets/secrets.env`)** | Runtime secrets (API keys, credentials, tokens) injected via `custom-environment-variables.json` mapping. Never committed to repo. |
| **Environment-specific config files** | `config/{NODE_ENV}.json` (e.g., `config/development.json`, `config/main.json`) for branch-specific non-secret settings. Prevents accidental overwrites when merging branches. File names match the value of `NODE_ENV` set by the deployment workflow. |
| **Environment variables** | Primary override in deployments and CI (mapped via `custom-environment-variables.json`). |
| **SDK `FALLBACK_DEFAULTS`** | Baked-in defaults shipped with `@rodit/rodit-auth-be` when the host defines no value. |

Enrollment and product copy are **not** part of tunable deployment config—they live under [`src/config/`](../src/config/) (how-to MCP content), separate from [`config/`](../config/) at the repo root.

---

## Priority order (effective value per key)

Resolution is implemented in `configsdk.js` → `get(pathStr, defaultValue)`. For a given key path (for example `NEAR_RPC_URL` or `SECURITY_OPTIONS.LOGIN_MODE`):

1. **`process.env` under the SDK naming convention**  
   The key path is turned into an environment variable name: uppercase, dot segments become underscores (for example `SECURITY_OPTIONS.LOGIN_MODE` → `SECURITY_OPTIONS_LOGIN_MODE`). If that variable is set, its value is parsed against the expected type for that key.

### Boolean encoding rule (uniform)

For boolean configuration values across all configuration sources (environment variables and `config/*.json`), only string values are supported:

- `"true"`
- `"false"`

Do not use JSON boolean literals (`true`/`false`) and do not use numeric/binary encodings such as `1`/`0`. Malformed boolean values are treated as invalid and the resolver falls back to SDK defaults when available.

**Migration checklist (repos still on JSON literals):**

1. Inventory every boolean key in `config/development.json` and `config/main.json` (including nested `SECURITY_OPTIONS.*`).
2. Rewrite literals to `"true"` / `"false"` **without changing the intended truth value** (encoding-only change).
3. Keep both branch files on the same encoding; mixed JSON/`string` across tiers is a conformance gap.
4. Prefer host parsers that accept string `"true"` / `"false"` only after cutover; temporary dual parsers (`boolean` **or** string) are acceptable during migration but should be removed once all committed values are strings.
5. Do **not** flip security-sensitive defaults (for example main-tier TLS skip → verified) in the same change as the encoding migration—coordinate ops separately.

Numeric keys (`MINTING_FEE`, ports, TTLs) stay numbers; this rule applies only to boolean flags.

2. **Host `node-config`**  
   Values from `config/{NODE_ENV}.json` (and optional `config/default.json` if present) after the `config` package merge rules, including overrides driven by `config/custom-environment-variables.json`.

3. **SDK `FALLBACK_DEFAULTS`**  
   Used only when no value is available from (1) or (2).

4. **Optional `defaultValue` argument to `config.get`**  
   Used only if the key is still undefined. *This repo* does not rely on that path for normal keys; each `config/<NODE_ENV>.json` is a **complete** file for its branch image.

### Fallback semantics for execution paths

When selecting behavior that changes runtime execution paths (for example auth identity source, route paths, or signing inputs), use **nullish fallback** (`??`) rather than truthy fallback (`||`) unless truthy behavior is explicitly required and documented.

- `??` falls back only on `undefined` or `null`.
- `||` falls back on any falsy value (`""`, `0`, `false`, `NaN`), which can silently override intentional configuration.

Use `||` primarily for presentation/logging defaults where truthy coercion is acceptable.

### Edge-case note: env fallback in SDK utils

In `sdk/utils.js`, the compatibility fallback uses `process.env[key] || null`. This means an empty string is treated as missing. Keep this behavior explicit in code comments and avoid relying on empty-string values in that fallback path.

**Application rule:** Import configuration through `@rodit/rodit-auth-be` (`config.get`). Avoid ad-hoc `process.env` in application code so priority stays consistent (including the Loki bootstrap IIFE in `src/app.js`).

---

## Managing configuration

### Configuration files

- **`config/<NODE_ENV>.json`** — Non-secret configuration for each branch. Committed to the corresponding branch. The file name matches the `NODE_ENV` value the workflow sets for that branch.
  - *This repo:* `config/development.json` (NODE_ENV: `"development"`, `development` branch) and `config/main.json` (NODE_ENV: `"main"`, `main` branch). Each file is **self-contained**; there is no shared application settings layer in git (do not add tunable keys to a hypothetical `config/default.json`).
- **`config/custom-environment-variables.json`** — Maps secrets from host `secrets/secrets.env` to config keys. Allows runtime override of secrets via environment variables.

*This repo — host `config/` layout:*

| File | When loaded | Contents |
| --- | --- | --- |
| [`config/development.json`](../config/development.json) | `NODE_ENV=development` | Full config for `api.dihola.io` / `development` branch |
| [`config/main.json`](../config/main.json) | `NODE_ENV=main` | Full config for `api.identyclaw.com` / `main` branch |
| [`config/custom-environment-variables.json`](../config/custom-environment-variables.json) | Runtime | Env var → config mapping |
| `secrets/secrets.env` (host, not in git) | Runtime | `NEAR_RPC_URL`, `LOKI_BASIC_AUTH`, production `SESSION_SECRET`, etc. |

`NODE_ENV` is set by CI or the container (`development` or `main`), not inside the JSON files.

### Secrets and environment variables

- **Single store per secret** — Each secret must have exactly **one** authoritative store. Do not duplicate the same credential across two or more stores (for example host `secrets/secrets.env`, GitHub Actions secrets, a vault, or committed `config/*.json`). Pick one store per secret and wire it only through [`config/custom-environment-variables.json`](../config/custom-environment-variables.json) or the appropriate CI/workflow binding. Runtime secrets belong on the host; CI/deploy-only credentials belong in GitHub Actions — never the same key in both. See [`cicd-deployment-standard.md`](cicd-deployment-standard.md#runtime-secrets-secretsenv).
- **`secrets/secrets.env`** (host-only, never committed) — Contains only runtime secrets. Each service defines its own set.
  - *This repo:* `LOKI_BASIC_AUTH`, `NEAR_CREDENTIALS_JSON_B64`, `NEAR_RPC_URL`, `VAULT_ROLE_ID`, `VAULT_SECRET_ID`.
- **Env → config mapping** is declared in [`config/custom-environment-variables.json`](../config/custom-environment-variables.json). When adding a new secret, update that file so operators can set it via a stable env name.
- **Secrets** (tokens, basic auth, private keys) must not appear in logs. The runtime snapshot **redacts** sensitive key paths (see below).

### Branch-specific deployment

- **`development` branch** → uses `config/development.json` → deploys to development server
- **`main` branch** → uses `config/main.json` → deploys to main server
- Merging `development` → `main` never overwrites main configuration

### Environment-specific configuration requirements

Certain config keys **must differ** between development and main branches. These are keys whose value is tied to a specific deployment target — using the wrong value will cause failures in the target environment.

- Each branch's `config/<NODE_ENV>.json` must contain the environment-appropriate value for these keys.
- **Do not synchronize these values across branches.** Each branch maintains its own value appropriate to its deployment target.
- All other keys are duplicated in both files so each branch image is self-contained.

*This repo — keys that must differ (authoritative values are in the JSON files; table for quick reference):*

| Key | `development` | `main` |
| --- | --- | --- |
| `SERVICE_NAME` | `api.dihola.io` | `api.identyclaw.com` |
| `SIGNPORTAL_API_URL` | signportal.dihola.io | signportal.roditcorp.com |
| `NEAR_CONTRACT_ID` | `2026v2-identyclaw-com.near` | `2026v1-identyclaw-com.near` |
| `MINTING_FEE` | `0.4` | `0.28` |
| `LOG_LEVEL` | `debug` | `info` |
| `WEBHOOK_TEST_ENABLED` | `true` | `false` |
| `LOKI_URL` | in JSON | use `secrets/secrets.env` |
| `SECURITY_OPTIONS.WEBHOOK_TLS_SKIP_VERIFY` | `"true"` | `"false"` |

`NEAR_CONTRACT_ID` is embedded in generated token IDs and signatures; using the wrong contract ID causes token validation failures in the target environment.

### Editing configuration *(this repo)*

When changing a setting:

1. Update [`config/development.json`](../config/development.json) and/or [`config/main.json`](../config/main.json) as appropriate (duplicate shared values in both only when they must stay in sync across branches).
2. Do **not** add application keys to a shared `config/default.json` layer.
3. After swagger auth changes, run `npm run update:permissions` (see [Generated `METHOD_PERMISSION_MAP`](#generated-method_permission_map) below).
4. For secrets, use host `secrets/secrets.env` and [`config/custom-environment-variables.json`](../config/custom-environment-variables.json) — never commit secrets in `config/*.json` except documented dev placeholders.

### Development placeholders *(this repo)*

Committed JSON may include **non-production placeholders** that must be overridden on main:

| Placeholder | Config path | Override on main |
| --- | --- | --- |
| `HMAC-session-secret-is-not-set` | `SECURITY_OPTIONS.SESSION_SECRET` | Set `SECURITY_OPTIONS_SESSION_SECRET` via `secrets/secrets.env` (mapped in `custom-environment-variables.json`) |

Treat [`config/main.json`](../config/main.json) and [`config/development.json`](../config/development.json) as the source of truth for all other tunable values — do not duplicate them in prose checklists.

### Application startup

1. **NODE_ENV is set by the deployment workflow** (not from config files):
   - `development` branch → NODE_ENV: "development" → loads `config/development.json`
   - `main` branch → NODE_ENV: "main" → loads `config/main.json`
2. Application loads `config/{NODE_ENV}.json` based on NODE_ENV value
3. `custom-environment-variables.json` overlays secrets from `secrets/secrets.env`
4. Final config = environment-specific base config + secret overrides from env file

**Important:** NODE_ENV must come from the deployment environment (workflow, container orchestration, or host environment), never from config files. This prevents circular dependencies and ensures the correct config file is loaded.

### Login endpoint path

`LOGIN_RODIT_PATH` defaults to `/api/login` in SDK fallback defaults and should be treated as the canonical configurable default for login-server path resolution.

### Generated `METHOD_PERMISSION_MAP`

`METHOD_PERMISSION_MAP` is generated from [`api-docs/swagger.json`](../api-docs/swagger.json) into the active environment file (`config/development.json` or `config/main.json`). Implementation: [`scripts/update-permissionsmap.js`](../scripts/update-permissionsmap.js).

| Context | Command |
| --- | --- |
| CI / deploy (one branch) | `NODE_ENV` from workflow → updates `config/${NODE_ENV}.json` before Docker build |
| Local / both files in git | `npm run update:permissions` (uses `--all-environments`) |
| Validate | `npm run validate:permissions` |

```bash
# Single environment
NODE_ENV=development node scripts/update-permissionsmap.js --permissions

# Both (commit swagger + map changes together)
npm run update:permissions
```

The generator uses the **last path segment** of each authenticated swagger path (for example `/api/me/identity` → `identity`). Unauthenticated routes are omitted.

---

## Validation

Before the HTTP server listens, startup calls **`validateConfig(logger)`** from the SDK (`config.validate`). It applies `VALIDATION_RULES` (required keys, types, sanity checks—for example `NEAR_RPC_URL` shape, `NEAR_CONTRACT_ID` non-empty, `LOG_LEVEL` allowed values). Failures abort startup and are logged as errors with structured context.

Operators should fix validation errors at the env or `config/` layer rather than patching code.

---

## Visualization via logs

Configuration is observable in these ways:

### 1. Validation phase (`validateConfig`)

During validation the SDK emits:

- **`info`** when validation starts and when it succeeds.
- **`debug`** lines per validated rule (`key` and redacted `value`), suitable for diagnosing “what did the server think this was?” without dumping the full tree at `info`. Use the same redaction as the [resolved snapshot](#resolved-startup-snapshot-required).

Use **`LOG_LEVEL=debug`** temporarily when diagnosing misconfiguration; avoid permanent `debug` in high-volume main unless you accept the volume and downstream cost.

### 2. Server listen confirmation *(this repo)*

When the listener starts, [`src/app.js`](../src/app.js) logs **`Server started`** with `port`, `env`, and registered endpoints. Use that line plus [`logging-standard.md`](logging-standard.md) for boot correlation.

### 3. Health endpoint

**`GET /health`** returns JSON `{ status, timestamp }` for load balancers and deploy scripts (see [`cicd-deployment-standard.md`](cicd-deployment-standard.md)). It does not expose full configuration.

### Resolved startup snapshot (required)

Every API logs effective configuration at container start so operators can audit it with `podman logs <api-container>` (or the mounted log directory). The same redaction applies to frontend build logs, mobile startup logs, and contract deploy logs.

**Reference (SignSanctum):** `src/utils/configLogging.js` — redacted snapshot via SDK `config.get` / `getResolved`. **Reference (lastcradle-be):** `src/services/startup-config.service.js` — delayed redacted snapshot. Services that lack the snapshot record the gap against planned improvement **13**.

#### Two startup log events (API)

| Event | When | Must include | Must not include |
| --- | --- | --- | --- |
| **Validation** | Before the HTTP server listens | Pass/fail; missing or invalid **key names** | Raw secret values |
| **Resolved snapshot** | After listen (delay ~15s when using a remote sink such as Loki so the record is not dropped) | Sorted map of effective keys with `value`, `source`, and optional `reason`; a summary such as `configKeyCount` | Raw passwords, tokens, private keys, basic auth, credential blobs, or URLs that embed API keys |

Message text for the snapshot line includes `Resolved configuration at startup` so deploy checks can find it.

#### Redaction

| Value state | Logged `value` for sensitive keys |
| --- | --- |
| Set (non-empty) | `PRESENT-REDACTED` |
| Missing or empty | `ABSENT` |

Treat a key as sensitive when its path contains `password`, `secret`, `token`, `private`, `basic_auth`, `credential`, `api_key`, `privkey`, or `authorization`. Keep a small allowlist for false positives (for example a credential **source mode** string that is not secret material).

Non-sensitive keys (ports, service names, contract IDs, feature flags) log real values.

Use the same redaction for the validation event, the resolved snapshot, and any `debug` per-key lines.

Skip full large JSON blobs (for example an entire permission map). Log presence and size or count instead.

#### Log levels

| Level | Content |
| --- | --- |
| `info` | Validation passed or failed, server started, resolved snapshot (redacted) |
| `debug` | Per-key detail only when values are already redacted |
| `error` | Validation failures with key names, not values |

`LOG_LEVEL` on **main** is `info` unless that environment’s tier file explicitly sets a different allowed level.

#### Main vs development

| Tier | Requirement |
| --- | --- |
| **main** | Required secrets logged as `ABSENT` fail startup or fail `/health`. Document the required `secrets.env` keys per host. |
| **development** | May warn on `ABSENT` optional secrets. Use the same redaction. |

Deploy verification commands live in [`cicd-deployment-standard.md`](cicd-deployment-standard.md#startup-configuration-logging-requirements).

---

## Review checklist (changes to config behavior)

- On an API or Node backend, new tunable behavior uses `config.get` from `@rodit/rodit-auth-be`, not ad-hoc `process.env` in route code.
- Runtime path selection (auth/signing/routing behavior) uses nullish fallback (`??`) unless a documented reason requires truthy fallback (`||`).
- New secrets or credentials stay in host `secrets/secrets.env` / env mapping—not in committed `config/*.json`, and each secret exists in only one store (not duplicated in GitHub Actions, vault, or another env file).
- Startup logs the resolved snapshot with `source` per key. Sensitive values use `PRESENT-REDACTED` or `ABSENT`.
- Frontend, mobile, and contract changes follow [Portable rules](#portable-rules-every-surface) for the surface they ship.
- **`custom-environment-variables.json`** is updated when operators need a documented env knob.
- **`VALIDATION_RULES`** (or upstream validation) covers any new mandatory main settings.
- After swagger auth changes, run `npm run update:permissions` and commit the updated `METHOD_PERMISSION_MAP` in the affected `config/<NODE_ENV>.json` file(s).
