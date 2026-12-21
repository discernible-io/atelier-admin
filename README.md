# Atelier Admin

<p align="center">
  <img src="docs/assets/atelier-cover.jpg" alt="Atelier — a gated git markdown workshop" width="100%" />
</p>

**Browser admin panel for [Atelier](https://github.com/discernible-io/atelier.git)** — sign in, browse gated markdown pieces, and open one to read.

Pairs with the Atelier gate API (`GET /v1/pieces`, `GET /v1/pieces/:id`, `GET /v1/tip`). The SPA never holds the atelier API key; nginx (or the Vite dev proxy) injects it server-side after SPA admin login.

| | |
| --- | --- |
| **Atelier** | [discernible-io/atelier](https://github.com/discernible-io/atelier.git) |
| **Stack** | React · Vite · nginx |
| **Tiers** | `development` \| `main` |

---

## Routes

| Path | Surface |
| --- | --- |
| `/login` | SPA admin user/password (`auth_basic`) → session probe (`GET /v1/tip`) |
| `/tasks` | Active work (`GET /v1/pieces?kind=work&status=Open&owner_set=true&due_date_set=true&peer_card=false`) |
| `/backlog` | Unowned open (`GET /v1/pieces?status=Open&owner_set=false`) |
| `/` | Authoritative closed pieces |
| `/graveyard` | Other closed pieces (`close_reason` Success / Abandoned / Duplicated) |
| `/directory` | Open peer-cards (`GET /v1/pieces?peer_card=true&status=Open`) |
| `/teams` | Team pieces (`GET /v1/pieces?kind=team`) |
| `/feed` | Change feed with per-event Filesign presence chips, feed health, workflow drift |
| `/watches` | Read-only feed watches (`GET /v1/feed/watches`) |
| `/docs/:id` | Markdown piece view (`GET /v1/pieces/:id`, optional `?at=<sha>`) with Filesign status for that revision |
| `/docs/:id/history` | Timeline, per-commit Filesign chips, and diff (`GET /v1/pieces/:id/history`, `GET /v1/pieces/:id/attestations`, `GET /v1/pieces/:id/diff`) |

---

## Local development

```bash
cp secrets.env.example secrets.env   # fill ADMIN_USER, ADMIN_PASSWORD, ATELIER_API_KEY
npm ci
npm start                            # Vite on :5175; syncs .env from branch tier
```

Authoritative public env: `.env.main` / `.env.development` (copied to a transient `.env` by `npm run env:sync`).

Browser calls are same-origin (`REACT_APP_API_BASE` empty). Login uses **SPA admin** credentials from `secrets.env`. The Vite middleware validates HTTP Basic, then replaces it with `ATELIER_API_KEY` when proxying `/v1` to your Atelier gate. That key never enters the browser.

Point the proxy upstream at your running Atelier instance (see [atelier](https://github.com/discernible-io/atelier.git) for gate setup).

Refresh the vendored gate contract after atelier API changes:

```bash
npm run sync:openapi   # → api-docs/target-swagger.json
```

---

## Secrets

Copy [`secrets.env.example`](./secrets.env.example) to `secrets.env` (gitignored):

| Key | Purpose |
| --- | --- |
| `ADMIN_USER` / `ADMIN_PASSWORD` | SPA login (nginx `auth_basic` / Vite middleware) |
| `ATELIER_API_KEY` | Gate Bearer key — injected by the proxy; never a `REACT_APP_*` value |

On a deployed host, the same fields live under the app runtime `secrets/` directory (not in the image or the client bundle).

---

## Deploy

CI builds an SPA-only nginx image and deploys over SSH. Pattern:

- **Branches:** `main` and `development`
- **Image:** GHCR `…/atelier-admin-nginx` (TLS + static `dist/`)
- **Host runtime:** certs, logs, and `secrets/` bind-mounted into the nginx container

Workflow: [`.github/workflows/deploy.yml`](./.github/workflows/deploy.yml)  
Local mirror: [`./scripts/deploy-local-podman.sh`](./scripts/deploy-local-podman.sh)

---

## Related

- [Atelier](https://github.com/discernible-io/atelier.git) — gated git markdown workshop (API, MCP, pre-receive)
- Operational standards under [`docs/`](docs/) (frontend-applicable subset)

---

## License

[GNU General Public License v3.0 or later](./LICENSE) (`GPL-3.0-or-later`).
