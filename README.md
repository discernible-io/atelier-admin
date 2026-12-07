# Atelier Admin

Repository: [discernible-io/atelier-admin](https://github.com/discernible-io/atelier-admin)

Admin panel for [atelier](https://github.com/discernible-io/atelier) — browse gated markdown documents and open one for reading. Scaffolded from [`mundoenblanco-admin`](https://github.com/discernible-io/mundoenblanco-admin).

## Routes

| Path | Surface |
| --- | --- |
| `/login` | SPA admin user/password (`auth_basic`) → session (`GET /v1/tip`) |
| `/` | Document table (`GET /v1/docs`) — sort by team, due date, owner, user, status |
| `/docs/:id` | Markdown document view (`GET /v1/docs/:id`) |

## Local development

```bash
npm ci
npm start          # Vite on :5175; syncs .env from branch tier
```

Authoritative env: `.env.main` / `.env.development` (copied to transient `.env` by `npm run env:sync`).

Browser calls are same-origin (`REACT_APP_API_BASE` empty). Login uses **SPA admin** credentials (`ADMIN_USER` / `ADMIN_PASSWORD` in host `secrets.env`); nginx (or the Vite dev middleware) validates them with HTTP Basic, then injects `ATELIER_API_KEY` when proxying `/v1` to `https://atelier.dihola.io:8787`. The atelier API key never enters the browser.

## Standards

Operational standards live under [`docs/`](docs/) (vendored from discernible-io/docs). This is a Vite SPA — frontend-applicable docs only.

## CI/CD

Mirrors the mundoenblanco-admin SPA pattern:

- **Branches:** `main` and `development`
- **Image:** GHCR `…/atelier-admin-nginx` — SPA-only nginx pod (TLS + `dist/`)
- **Host runtime:** `~/atelier-admin-app`
- **Port:** **9743**
- **Domain:** `admin.dihola.io` · API [`atelier.dihola.io:8787`](https://atelier.dihola.io:8787)

Workflow: `.github/workflows/deploy.yml`  
Local mirror: `./scripts/deploy-local-podman.sh`
