# TODO

- [ ] Wire Rodit federated login when `ATELIER_RODIT_AUTH_ENABLED` is used in production (also proxy `/api/login*`; mutations need a real gate actor, not only SPA Basic + shared `ATELIER_API_KEY`)
- [ ] Document mutations (claim / patch / events via `POST /v1/batch` + `base_sha` / `if_match`) from the admin UI — after identity
- [x] List views use gate presets (`owner_set` / `due_date_set` / `close_reason`) instead of deprecated `GET /v1/views/*`
- [ ] Piece history / feed / attestations read surfaces
- [x] Filesign signature display on piece and history
- [x] Copyable filesign package for independent verification (gate 4.0.13)
- [x] Frontend SHA-256 of filesign.request compared with envelope.hash
