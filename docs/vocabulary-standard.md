# Vocabulary Standard

> **Before editing:** Review [`documentation-standard.md`](documentation-standard.md).

**Created:** 2026-05-16  
**Last reviewed:** 2026-10-27

Frontend, backend, API, mobile, and smart-contract code share one word per concept. Deployment tiers use the two names below. Identifier shape is in [`coding-standard.md`](coding-standard.md).

Deployment and configuration in RODiT service repositories use two environment names, aligned with Git branches:

| Term | Branch | `NODE_ENV` | Config file | Nginx config |
| --- | --- | --- | --- | --- |
| **development** | `development` | `development` | `config/development.json` | `nginx/nginx.development.conf` |
| **main** | `main` | `main` | `config/main.json` | `nginx/nginx.main.conf` |

## Use consistently

- Say **main** (not *production*, *prod*, or *live*) for the branch, host, server, credentials, and runtime tier served by `main`.
- Say **development** for the parallel tier served by `development`.
- GitHub Actions secrets use the `_MAIN` and `_DEVELOPMENT` suffixes (for example `SSH_HOST_MAIN`).
- Local Podman deploys use `TARGET=development` (default) or `TARGET=main` (see `scripts/deploy-local-podman.sh`).

## Do not rename

These are tool or ecosystem names, not deployment tiers:

- `npm ci --production` / `npm install --production` — omit dev dependencies in images
- `.env.production.local` — Create React App override filename (not used for branch mapping here)
- **mainnet** — NEAR network name

## One term across surfaces

Use the registered word in UI copy, logs, comments, and identifiers. When a second surface needs a concept that has no term yet, add it here if every service shares it, or in that service’s docs if only that product uses it. Use the new term in the same change. A second word for a registered concept is a conformance gap.

| Term | Use for |
| --- | --- |
| `development` | Deployment tier, branch, and `NODE_ENV` served by the `development` branch |
| `main` | Deployment tier, branch, and `NODE_ENV` served by the `main` branch |
| `requestId` | Correlation id on logs and API error bodies |
| `passed`, `not-passed` | Test outcomes ([`test-constitution.md`](test-constitution.md) and [`coding-standard.md`](coding-standard.md)) |
| `error.code`, `error.message` | Machine-readable and human-readable API error fields |
| `result` | Log outcome: `success`, `failure`, `error`, `source_error` ([`logging-standard.md`](logging-standard.md)) |
| `sourceId` | Origin of a logged action (caller, upstream, screen, or contract method) |
| `source` | Layer that supplied a configuration value: `environment`, `tier file`, `sdk default`, `call default` ([`configuration-standard.md`](configuration-standard.md)) |

`result` describes a log outcome. Test runs use `passed` and `not-passed`.

## Related docs

- [`coding-standard.md`](coding-standard.md) — identifier shape, one implementation, unused code, tests
- [`configuration-standard.md`](configuration-standard.md) — config file layout and `NODE_ENV`
- [`cicd-deployment-standard.md`](cicd-deployment-standard.md) — CI/CD and host setup
- [`logging-standard.md`](logging-standard.md) — `result` and cause fields
