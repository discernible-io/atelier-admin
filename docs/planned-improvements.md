# Planned improvements

> **Before editing:** Review [`documentation-standard.md`](documentation-standard.md).

**Created:** 2026-05-24  
**Last reviewed:** 2026-10-27

Cross-service backlog referenced by the standards. Items are numbered for stable cross-references; add new rows rather than renumbering existing ones.

| # | Area | Improvement | Status |
| --- | --- | --- | --- |
| 10 | Error handling | Migrate route handlers from ad hoc `res.status(...).json({ error, message?, requestId })` to SDK `errorResponse.sendError()` per [`error-handling-standard.md`](error-handling-standard.md) | **Done** on host APIs: `signsanctum-idc`, `signportal-idc`, `lastcradle-be` (2026-10-22). Keep the number for cross-references; new services must adopt `sendError` from day one |
| 11 | Error handling | Align global error middleware in `src/app.js` with the standard compact error body and `sendError()` (including `415`, `404`, and uncaught errors) | **Done** on the same three APIs (2026-10-22). New services must wire global handlers the same way |
| 12 | Coding | Apply [`coding-standard.md`](coding-standard.md) on new and touched code: vocabulary names, one implementation per behavior, removal of unused code, a test per observable outcome, and the toolchain and code-workflow gates added 2026-10-27 | **Open.** New code complies immediately. Existing repositories record remaining gaps in root `TODO.md` |
| 13 | Configuration | Log the required redacted startup snapshot with `source` per key ([`configuration-standard.md`](configuration-standard.md#resolved-startup-snapshot-required)). Frontend builds log the tier env file and each public key | **Open** where a service still lacks the snapshot. The CI/CD check already expects the API line `Resolved configuration at startup` |
| 14 | Logging | `warn` and `error` include `operation`, `sourceId`, `result`, and `resultText` or `error.message` ([`logging-standard.md`](logging-standard.md#cause-fields)) | **Open** on existing call sites. Fix the call site when you touch it |
| 15 | Mobile and contracts | Apply the configuration and logging surface bindings. Name a proven reference implementation in those standards once one exists | **Open.** No mobile or contract reference is recorded in this repo yet |
| 16 | CI/CD supply chain | Adopt checklist rows 10–16 in [`cicd-deployment-standard.md`](cicd-deployment-standard.md#adoption-checklist-score-aligned-vs-partial): SHA-pinned actions, `npm audit` at high or stricter, Trivy on pushed images, deploy concurrency, Node patch match, `:latest` only from `main`, PR verify without deploy | **Open** on workflows that still use floating action tags or skip audit, image scan, or concurrency. SignPortal, SignSanctum, idclawserver-idc, and mintserver-idc already show pieces of this set |

## Notes

- Track progress in the consuming service repository; this file lives in **discernible-io/docs** for shared visibility.
- When an item is completed in a service, note the service name and date in the **Status** column or close the row—do not delete the number (other docs may cite it).
- Browser SPAs (for example `mintclient-idc`) and static sites are out of scope for items 10–11; they have no API error envelope.
- Items 12–15 apply on every surface named in the [applicability matrix](documentation-standard.md#applicability-matrix). Static sites skip 13–15 when they have no runtime configuration or logger.
