# Backend-configured Web Scraper Catalog

Date: 2026-11-21. App version: 0.2.0. Work remains on the existing main branch.

## Contract

The SDK catalog endpoint is GET /web-scraper/sdk/operations, without authentication. It returns resource=web_scraper_sdk and schema_version=1. The configured order, operation ID, platform host, and display name drive the action selector. The existing /web-scraper/schema/parameters endpoint supplies each selected operation's input fields.

The executable fixed seven-operation list and fixed field-name allowlist have been removed. Text operations using /builder are supported. Video/audio operations and /video_builder are outside this App's JSON text-task scope and are excluded. Unknown execution paths, duplicate IDs, conflicting value/spider_id fields, malformed host metadata, and incompatible schemas are rejected.

UI labels stay English and include a host prefix to distinguish generic names such as Profile URL. Wire IDs, enum values, and collected content are not translated. Input fields named like action controls use an injective namespace in the editor, while the Builder receives their original parameter keys.

## Availability and Cache

- Fetch the SDK catalog for each choice lookup and task execution. Concurrent requests coalesce, but catalog membership is not held for the five-minute field-schema cache duration.
- Treat an empty successful catalog as authoritative. Disabled/removed items are not restored from snapshots.
- Fail closed on SDK catalog timeouts, 5xx, malformed responses, or authorization errors.
- Parameter schemas retain transient-only same-environment fallback. A newly configured operation without an existing parameter snapshot requires a successful live schema response.
- Catalog metadata revisions isolate parameter caches and in-flight requests. A response started under obsolete metadata cannot populate the current cache.
- Environment catalogs can differ. Artifact parity checks require identical application features and contracts, not equal catalog counts or IDs.

## Production Rollout

The test SDK endpoint is live. The production SDK endpoint returned HTTP 404 on 2026-11-21.

The synchronized production package calls the production SDK endpoint. Before its first successful SDK response, a 404 may use only the package's own legacy production snapshot, whose resource is web_scraper. It never fetches the test catalog or falls back to the unrestricted public catalog. Any other failure stops execution.

After SDK success in the current runtime, a later 404 cannot restore the legacy list. A package with a refreshed SDK snapshot also never permits this legacy fallback. After production rollout, refresh the production snapshot to retire the cold-start legacy compatibility path permanently. The compatibility flag is not persisted across independent serverless runtimes; a legacy-snapshot build cannot remember a prior runtime's successful rollout observation.

## Verification

Targeted regression tests cover new IDs and fields, backend ordering, empty/removed membership, unsupported media, metadata validation, production-only 404 compatibility, SDK-outage handling, concurrent metadata changes, numeric wire types, and parameter/control name collisions.

The actual test-package choices and parameter functions were executed through the official Zapier tester against the new endpoint. All returned configured operations and forms matched the backend. Separate read-only probes observed six and then seven configured operations during the session; no admin configuration was modified by this work.

After the test package passed, the production package was synchronized to version 0.2.0. Its real SDK endpoint returned 404, and all legacy production choices/forms passed the explicit same-environment compatibility check. The legacy snapshot was reordered to the prior release's recorded operation order, without importing test configuration or claiming a new production catalog capture. The final full verification passed 107 tests and both official structural builds.

A bounded real test task submission initially returned InsufficientBalance. After the user refilled both tokens, both environments accepted new tasks and production completed and downloaded successfully. The test task remained running after about 10 minutes, with TaskNotReady on final result retrieval. See LIVE-VERIFICATION.md for evidence. New-ID submission request construction is also covered by transport-mocked regression tests. Existing credential authorization was reused without copying secrets into the packages.

Run `node scripts/check-sdk-catalog.mjs test` or `node scripts/check-sdk-catalog.mjs production` with Node.js 22 after building the selected package. The production check explicitly reports production_legacy_snapshot when it verifies the 404 rollout behavior; it does not report that fallback as a live SDK response.

See STATUS.md for the final verification count and release archive paths.

Final artifacts: `artifacts/release-hOKKLT`, containing separate production/test 0.2.0 package ZIPs, source ZIPs, and Zapier deployment ZIPs. Both clean runtime installations, independent imports, official local CLI validation/builds, and extracted deployment-ZIP imports passed. All seven checksum entries were independently verified. No App deployment or backend rollout was performed.
