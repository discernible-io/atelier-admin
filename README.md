# Atelier Admin

Repository: [discernible-io/atelier-admin](https://github.com/discernible-io/atelier-admin)

Admin panel for [atelier](https://github.com/discernible-io/atelier) — browse gated markdown documents and open one for reading. Scaffolded from [`mundoenblanco-admin`](https://github.com/discernible-io/mundoenblanco-admin).

## Routes

| Path | Surface |
| --- | --- |
| `/login` | Bearer API key → session (`GET /v1/tip`) |
| `/` | Document table (`GET /v1/docs`) — sort by team, due date, owner, user, status |
| `/docs/:id` | Markdown document view (`GET /v1/docs/:id`) |

## Local development

```bash
npm ci
npm start          # Vite on :5175; syncs .env from branch tier
```

Authoritative env: `.env.main` / `.env.development` (copied to transient `.env` by `npm run env:sync`).

Browser calls are same-origin (`REACT_APP_API_BASE` empty): Vite proxies `/v1` locally, and the SPA nginx image proxies `/v1` + `/api` to `https://atelier.dihola.io:8787`. Sign in with an `ATELIER_API_KEYS` Bearer token.

## Standards

Operational standards live under [`docs/`](docs/) (vendored from discernible-io/docs). This is a Vite SPA — frontend-applicable docs only.

## CI/CD

Mirrors the mundoenblanco-admin SPA pattern:

- **Branches:** `main` and `development`
- **Image:** GHCR `…/atelier-admin-nginx` — SPA-only nginx pod (TLS + `dist/`)
- **Host runtime:** `~/atelier-admin-app`
- **Port:** **9743**
- **Domain:** `admin.atelier.dihola.io` · API [`atelier.dihola.io:8787`](https://atelier.dihola.io:8787)

Workflow: `.github/workflows/deploy.yml`  
Local mirror: `./scripts/deploy-local-podman.sh`
