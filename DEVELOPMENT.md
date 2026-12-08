# Thordata Zapier Dual-Package Implementation Plan

> **For agentic workers:** Use the `executing-plans` skill to implement this plan task by task when implementation begins. Follow the user's explicit requirement to work on the existing `main` branch without a new worktree. The current milestone is documentation only. Steps use checkbox syntax for tracking future implementation.

**Goal:** Build matching test and production Zapier integration packages for Thordata SERP and Web Scraper, with English application code and UI, while preserving multilingual collected data.

**Architecture:** A shared TypeScript application factory provides authentication, four actions, schema-driven fields, result normalization, and file hydration. Two thin package entry points inject immutable endpoint and snapshot configurations. Both packages build into independent, deployable artifacts with distinct Zapier application identities.

**Tech Stack:** Node.js 22, TypeScript, Zapier Platform CLI/core 19.3.0, ESM, Vitest, HTTP request mocks, npm workspaces, and an explicit bundling step. Pin development dependency versions and commit the resulting lockfile during implementation.

**Document date:** 2026-11-20. **Status:** Implemented for local package delivery. See [STATUS.md](./STATUS.md) for verified results, deliverable paths, and unexecuted deployment checks. The task checklist below retains the original plan; the status document is the execution record.

**2026-11-21 update:** [SDK-CATALOG.md](./SDK-CATALOG.md) supersedes the fixed-operation baseline, field allowlist, equal catalog-count requirement, and catalog fallback behavior below. Version 0.2.0 uses backend-configured membership and generic supported parameter schemas. The original seven operations describe the initial baseline only.

---

## 1. Binding Requirements

| ID | Requirement | Acceptance evidence |
|---|---|---|
| R01 | Develop directly on the existing `main` branch | Branch check before and after work |
| R02 | Do not create a branch or worktree | All changes remain in the existing checkout |
| R03 | Keep this project inside the Zapier directory | File-change and artifact inventory |
| R04 | Deliver two separately deployable packages | Both packages load, validate, build, and have isolated deployment identities |
| R05 | Test package calls test endpoints only | HTTP contract tests and built-artifact endpoint scan |
| R06 | Production package calls production endpoints only | HTTP contract tests and built-artifact endpoint scan |
| R07 | Authored application text and code are English | Source, decoded-literal, schema-UI, and artifact checks |
| R08 | Preserve Chinese and other Unicode data | Round-trip tests covering input, returned records, and result files |
| R09 | Support SERP and Web Scraper | Successful action tests and environment-specific live evidence |
| R10 | Produce the development document before implementation | This document; implementation tasks remain unchecked |
| R11 | Prepare the production App for eventual public listing | Public metadata and publishing checklist; approval is a separate outcome |

The root repository is `acen-sdk-package`. The project root is `zapier`. All relative paths in this document are relative to the project root unless a full path is supplied.

`RESEARCH.md` is historical research. This document supersedes its tentative directory layout and makes a four-action, existing-API implementation the first deliverable. Callback-based execution is a separately defined extension, not a hidden dependency for delivering the two initial packages.

## 2. Product Scope and Release Boundaries

### 2.1 Initial application: identical four-action feature set

| Stable action key | English display name | Behavior |
|---|---|---|
| `run_search` | Run Search | Execute one SERP request and return a normalized result object |
| `start_data_task` | Start Data Task | Submit one Web Scraper task and return its task ID immediately |
| `get_task_status` | Get Task Status | Read the upstream state of one task without creating another task |
| `get_task_results` | Get Task Results | Read results from an existing completed task; support preview and file modes |

Use `creates` for these execution actions. A SERP execution returns one response object containing related result rows. Do not define a Zapier Search operation that incorrectly wraps multiple independent matches into a single fake match. A future Find operation must follow Zapier's Search array contract.

The initial App has no visible polling or REST Hook trigger. Hidden dropdown providers may be used if the selected core API requires them; they are not customer-facing event triggers. Prefer function-based choices in core 19.3.0.

Do not add Dataset purchases, subscriptions, proxy management, media downloads, scheduled monitoring, or account mutations. Users can combine the App with Schedule, Delay, Filter, and their destination apps.

### 2.2 Web Scraper operation baseline

Use one generic task action with an operation selector. Do not generate separate actions for each website. The initial internal allowlist is the seven operations already exercised by the existing integrations:

| Operation ID | Host | Required input | Optional input |
|---|---|---|---|
| `linkedin_company_information_by-url` | `linkedin.com` | `url` | None |
| `linkedin_job_listings_information_by-job-url` | `linkedin.com` | `job_url` | None |
| `youtube_video-post_by-keyword` | `youtube.com` | `keyword` | `num_of_posts` |
| `youtube_video-post_by-explore` | `youtube.com` | `url` | `all_tabs` |
| `facebook_profile_by-profiles-url` | `facebook.com` | `url` | None |
| `twitter_profile_by-profileurl` | `x.com` | `url` | None |
| `amazon_product_by-category-url` | `amazon.com` | `url`, `page_turning` | `sort_by` |

Fetch the parameter contract from the matching environment. Preserve enum wire values, including existing misspellings such as `flase`, when the API requires them. Present an English label while sending the original value. Require an explicit bounded `num_of_posts` in product examples; do not silently change the upstream meaning of an omitted field.

The full public operation catalog is discovery data, not the supported-operation contract. New operations require schema compatibility, result fixtures, successful execution evidence, and an intentional version update.

### 2.3 Bright Data reference and public listing

Bright Data's public Zapier page currently lists a generic website action and a separate snapshot-download action. This is a useful product reference. The listing also contains wording that differs from the current wording restrictions in Zapier's publishing requirements. Neither the listing nor the policy alone proves that an identical new submission will be accepted.

Proceed with the application and its generic actions. Before public submission, review the actual operation selector, labels, descriptions, samples, and capabilities against the current rules. Do not disguise capabilities or treat private deployment as an exemption. Public review preparation must not block local implementation or require inventing a user-saved-task API in the initial scope.

References: [Bright Data App](https://zapier.com/apps/bright-data/integrations), [publishing requirements](https://docs.zapier.com/integrations/publish/integration-publishing-requirements).

## 3. Language and Data Preservation Contract

### 3.1 English-only authored application surface

The English requirement includes source files, comments, test names, code examples, UI labels, help text, placeholders, operation descriptions, validation errors, log messages, static samples, package metadata, README files, and generated application code.

Use English for all new project documentation. Keep the pre-existing Chinese research document outside every package allowlist. Do not copy Chinese comments from sibling projects. Chinese text encoded as `\uXXXX` in application messages is still a violation.

Generated schema presentation text is part of the UI. Request English where supported, maintain English overrides for the supported operation catalog, and generate a readable English label from an ASCII parameter key when upstream labels are not English. Unsupported explanatory text should be omitted rather than shown in another language. Parameter keys and required wire enum values are protocol data, not text to translate.

### 3.2 Preserve user and collected data

- User search queries, URLs, task parameters, record values, nested record keys, titles, snippets, and file content may contain any valid Unicode text.
- Do not translate, transliterate, remove Han characters, or replace data with English summaries.
- Do not use a global ASCII filter or run the authored-source language check against live records.
- Use UTF-8 for HTTP serialization, JSON, files, and fixtures. JSON escaping is acceptable only when round-tripping preserves the same characters.
- Keep app-level error messages in English. Do not append uncontrolled upstream error prose to them. Upstream error records inside an explicitly returned dataset remain data and may be multilingual, subject to secret removal.

The language checker must inspect authored source and decoded string/template literals. It must also inspect the UI portions of bundled schemas and both compiled apps. External dependencies are outside the authored-source scan. A non-English payload fixture is allowed only as a clearly identified data fixture with provenance, never as an executable code file or UI sample. A Han-character check is necessary but does not by itself prove that all prose is English; review UI text as well.

Example Unicode round-trip test with English-only test source:

```ts
import { expect, it } from 'vitest';

it('preserves multilingual payload values through JSON serialization', () => {
  const value = String.fromCodePoint(0x4e2d, 0x6587, 0x1f680);
  const payload = { title: value, nested: { value } };
  expect(JSON.parse(JSON.stringify(payload))).toEqual(payload);
});
```

The generated string above is test data, not an application message. Integration tests must also run that data through actual request serialization and result normalization.

## 4. Repository and Package Layout

```text
zapier/
  AGENTS.md
  DEVELOPMENT.md
  RESEARCH.md
  package.json
  package-lock.json
  tsconfig.json
  vitest.config.ts
  .gitignore
  src/
    app.ts
    config/types.ts
    authentication.ts
    http/request.ts
    http/errors.ts
    http/redaction.ts
    schema/serp.ts
    schema/web-scraper.ts
    schema/presentation.ts
    schema/repository.ts
    serp/parameters.ts
    serp/results.ts
    web-scraper/catalog.ts
    web-scraper/parameters.ts
    web-scraper/results.ts
    creates/run-search.ts
    creates/start-data-task.ts
    creates/get-task-status.ts
    creates/get-task-results.ts
    hydrators/task-file.ts
    samples/actions.ts
  scripts/
    build.mjs
    check-language.mjs
    check-artifacts.mjs
    check-parity.mjs
    check-docs.mjs
    update-snapshots.mjs
    verify.mjs
    smoke.mjs
    package-release.mjs
  test/
    app.test.ts
    environment.test.ts
    authentication.test.ts
    http.test.ts
    schema.test.ts
    parameters.test.ts
    run-search.test.ts
    start-data-task.test.ts
    get-task-status.test.ts
    get-task-results.test.ts
    task-file.test.ts
    unicode.test.ts
    artifact.test.ts
    support/mock-transport.ts
    fixtures/
  thordata-zapier/
    package.json
    src/index.ts
    src/environment.ts
    schemas/serp.json
    schemas/web-scraper.json
    schemas/provenance.json
    README.md
    PRIVACY.md
    CHANGELOG.md
    LICENSE
    .env.example
    .zapierignore
    .zapierapprc
    dist/index.js
    build/
  thordata-zapier-testenv/
    package.json
    src/index.ts
    src/environment.ts
    schemas/serp.json
    schemas/web-scraper.json
    schemas/provenance.json
    README.md
    PRIVACY.md
    CHANGELOG.md
    LICENSE
    .env.example
    .zapierignore
    .zapierapprc
    dist/index.js
    build/
  artifacts/
  evidence/
```

Generated outputs and `.zapierapprc` are shown to describe their future locations; they do not exist as a result of this plan. Registration creates real `.zapierapprc` files. Never invent an app ID or copy the production ID into the test package.

### 4.1 Shared implementation and standalone outputs

- `src/app.ts` exports `createApp(environment, snapshots, version)`. Configuration is passed explicitly; there is no process-wide mutable environment switch.
- Package entry points import only their own environment and snapshots. Shared source must not import either environment module.
- Bundle shared code and matching snapshots into each package's `dist/index.js`. Keep `zapier-platform-core` as an external production dependency so its runtime behavior and callable function paths remain available to Zapier.
- Use ESM package entry points with `main: dist/index.js` and match the pinned CLI's supported bundling configuration. Disable function-name minification; hydrators must remain reachable through the App's registered `hydrators` object.
- Each package archive includes its manifest, runtime bundle, English package docs, license, and lock information sufficient for a clean installation. It must not depend on `../src`, another workspace, a symlink, or an absolute developer-machine path at runtime.
- The root lockfile is the authoritative development dependency lock. The release script materializes a standalone lockfile for each staged package from the pinned dependency graph, then verifies installation with `npm ci` in an isolated directory under `artifacts/`. Dependency resolution changes must fail reproducibility checks.
- Do not synchronize two handwritten copies of business code or use global text replacement to create the test package.

### 4.2 Package and application identity

| Property | Production | Test |
|---|---|---|
| Package directory/name | `thordata-zapier` | `thordata-zapier-testenv` |
| App display name | Thordata | Thordata Test |
| Initial version | `0.1.0` | `0.1.0` |
| Initial visibility | Private | Private |
| Eventual visibility | Eligible for public submission | Remains private |
| App registration | Separate production app ID | Separate test app ID |
| Credentials | Production credentials | Dedicated test credentials |
| Schema provenance | Production origins | Test origins |

Keep action keys, parameter keys, and normalized output contracts identical. Differences are limited to identity, endpoints, environment snapshots, and explicit test-environment notices. Do not publish two public Apps for the same product.

## 5. Exact Environment Configuration

The initial endpoint table comes from the existing production and test n8n packages, not guessed host substitutions.

| Configuration | Test | Production |
|---|---|---|
| `apiOrigin` | `http://api-dev-test.thordata.com` | `https://api.thordata.com` |
| `scraperOrigin` | `http://serp-dev-test.thordata.com` | `https://scraperapi.thordata.com` |
| `serpPath` | `/request_testasdadsa` | `/request` |
| `serpSchemaPath` | `/serp/playground/schema?lang=en` | `/serp/playground/schema?lang=en` |
| `serpAuthTestPath` | `/mcp/serp/history?page=1&page_size=1` | `/mcp/serp/history?page=1&page_size=1` |
| `webSchemaOperationsPath` | `/web-scraper/schema/operations` | `/web-scraper/schema/operations` |
| `webSchemaParametersPath` | `/web-scraper/schema/parameters` | `/web-scraper/schema/parameters` |
| `builderPath` | `/builder` | `/builder` |
| `taskStatusPath` | `/api/web-scraper-api/tasks-status` | `/api/web-scraper-api/tasks-status` |
| `taskListPath` | `/api/web-scraper-api/tasks-list` | `/api/web-scraper-api/tasks-list` |
| `taskDownloadPath` | `/api/web-scraper-api/tasks-download` | `/api/web-scraper-api/tasks-download` |
| `fileDownloadPath` | `/download` | `/download` |

`serpPath`, `builderPath`, and `fileDownloadPath` use `scraperOrigin`. All other paths use `apiOrigin`.

The test hosts currently use HTTP in the reference integration. Anonymous HTTPS probes on both test hosts returned `SEC_E_CERT_EXPIRED` on 2026-11-20. Do not disable certificate checks, silently rewrite HTTPS to HTTP, or route failed test requests to production. The fixed HTTP test configuration is private test infrastructure and must use dedicated test credentials. If hosted Zapier execution or network policy rejects it, repair TLS or provide a valid test HTTPS origin, then update the reviewed configuration explicitly. This affects live verification, not writing or unit-testing the packages.

The production `/web-scraper/sdk/operations` endpoint returned 404 during the earlier research. It is not an initial dependency. Use the established schema catalog intersected with the local allowlist. When the SDK catalog is released, add it in a separate tested change.

The application exposes no editable base URL field. All authenticated requests and download origins are allowlisted. Schema caches are keyed by environment and schema identifier. Test schemas must never fall back to production snapshots.

Configuration interface:

```ts
export interface EnvironmentConfig {
  readonly id: 'test' | 'production';
  readonly apiOrigin: string;
  readonly scraperOrigin: string;
  readonly serpPath: '/request_testasdadsa' | '/request';
  readonly appTitle: 'Thordata Test' | 'Thordata';
  readonly operationBudgetMs: 25000;
  readonly schemaTimeoutMs: 3000;
  readonly maxInlineBytes: 1048576;
  readonly maxDownloadBytes: 10485760;
}
```

The byte limits above are initial product limits, deliberately below Zapier's transport limits. The deadline applies to the whole invocation, not independently to every HTTP request.

## 6. Authentication and Request Transport

### 6.1 Custom authentication fields

| Key | Type | Required rule |
|---|---|---|
| `serp_api_key` | Password | At least one credential must be provided |
| `web_data_api_token` | Password | Required for Web Scraper actions |
| `connection_name` | String | Required non-secret label to distinguish connections |

Authentication must validate each populated credential. SERP authentication uses the read-only history request in the endpoint table. Web authentication uses `POST taskListPath` with `page=1&size=1` and the `sign` header. A successful empty list is valid authentication. Check the body business code and expected shape, not merely HTTP 200.

These auth test endpoints are confirmed in local backend code; successful credentialed behavior in each environment remains an implementation smoke test. If an environment lacks the endpoint, return an English service-unavailable error and record the missing capability. Do not silently replace an auth check with a billable search.

Version 0.1.0 uses `serp_api_key` for SERP and `web_data_api_token` for Web Scraper, with no implicit cross-field fallback. A Web-only connection can use the three task actions; a SERP-only connection can use Run Search. If a general token also supports SERP, the user may explicitly enter that value in the SERP field and the read-only validation must succeed. This keeps credential selection deterministic without assuming every key is interchangeable.

No automatic credential copying between App IDs. Never use a secret or a secret suffix as the connection label. The test response returns only the non-secret label and booleans indicating which supplied credentials were verified; do not persist those booleans as an entitlement guarantee.

### 6.2 Transport rules

- Use `z.request` for outbound API and file requests. Do not reuse SDK code that performs native `fetch` or long-running polling.
- Attach Bearer auth only to SERP and builder requests; use `sign` for the task APIs. Public schema calls have no credentials.
- SERP requests use `application/x-www-form-urlencoded`, `platform: zapier`, and `api-source: sdk` headers, with protected JSON-result parameters.
- Web task POSTs use form fields `api_source=sdk` and `source_platform=zapier` at the top level. Do not nest them inside `spider_parameters`.
- Reject redirects for authenticated requests. Download URLs must match the selected environment's exact origin, path, task ID, and JSON type.
- Carry a 25-second invocation deadline through schema, API, parse, and formatting steps. Abort individual requests when the remaining budget expires.
- Do not log authData, raw requests, raw responses, raw URLs containing credentials, or entire bundles. Log English event names, sanitized task IDs, stages, durations, and normalized error codes only.

### 6.3 Error mapping

| Condition | English error code/message behavior |
|---|---|
| No credential for the chosen action | `MissingCredential`; identify the required connection field |
| HTTP 401 or confirmed auth codes 10013/10014/10047/10048 | `AuthenticationFailed`; request reconnection |
| HTTP/business 402 | `InsufficientBalance`; explain that credits are required |
| HTTP/business 403 | `PermissionDenied`; explain missing product access |
| Invalid input | `InvalidParameters`; identify a safe English field label |
| Unexpected success envelope or invalid JSON | `InvalidResponse`; include stage and safe task ID only |
| Task not ready | `TaskNotReady`; retry result retrieval with the same task ID |
| Explicit failed task/all failed records | `TaskFailed`; preserve task ID for recovery |
| Uncertain submission after timeout/reset/5xx | `SubmissionUnknown`; do not claim no task was created |
| Response exceeds configured limits | `ResultTooLarge`; select file mode or reduce task size |
| Unsupported/removed schema operation | `OperationUnavailable`; do not substitute another operation |

Only mark a credential expired when evidence identifies authentication failure. Balance or schema failures must not disconnect an otherwise valid account. Keep HTTP and business status mappings separate.

For mutation submission, explicitly control core 19's automatic 429 handling. Retry only when the server clearly guarantees the task was not accepted. Read-only status/result requests may use `ThrottledError` with a bounded delay. Never use throttling errors as a long-poll loop around a submitting action. Zap replay can rerun the whole action; without server-side idempotency, the initial package cannot guarantee exactly-once billing.

## 7. Action Contracts

### 7.1 Run Search

Inputs: `engine` (required choices), engine-specific fields, `extra_parameters` (optional JSON object), and `max_results` (integer, default 10, range 1–100).

Derive the primary query field from the engine schema instead of assuming every engine uses `q`. Respect `text`, `url`, `product_id`, `author_id`, and other supported query keys. Apply visible defaults, mapped values, validated extra parameters, then protected controls. Force `isjson=1`; use the existing JSON-mode semantics. Do not permit extra parameters to replace credentials, origin, engine, or source markers.

Default engine: `google`. Build adapters for the 34 discovered engine definitions, but treat runtime availability and successful latency tests as separate evidence. Missing or disabled engines fail explicitly. No automatic multi-page search in the initial release.

Return stable metadata and common line-item fields:

```json
{
  "engine": "google",
  "query": "workflow automation",
  "task_id": "sample-search-task",
  "status": "completed",
  "returned_count": 1,
  "truncated": false,
  "records": [{ "position": 1, "title": "Example", "url": "https://example.com", "snippet": "Example result" }],
  "raw_result_json": "{\"organic\":[{\"title\":\"Example\",\"link\":\"https://example.com\"}]}"
}
```

Only populate common fields when the source provides them. Preserve the complete bounded result in `raw_result_json` for engine-specific data. `max_results` limits projected records; it is not a promise to reduce upstream billing or response size. Account for the combined serialized size of metadata, records, and raw JSON. If raw data cannot fit, return an explicit size error rather than silently deleting content.

If an engine has no stable common record mapping, return an empty `records` list and preserve `raw_result_json`; document that engine's actual fields. If no task ID is provided, omit it from live output and do not mark it required in static outputFields. A legitimate zero-result query returns an empty list without a fake row.

### 7.2 Start Data Task

Inputs: `operation` (allowlisted ID), schema-driven task fields, `include_errors` (boolean, default true), and `file_name` (default `{{TasksID}}`). Submit one parameter object wrapped in an array as required by the builder; do not accept an unbounded batch in version 0.1.0.

Wire request fields are `spider_name`, `spider_id`, `spider_parameters`, `spider_errors`, `file_name`, and the source markers. The operation catalog determines `spider_name`; users cannot override the service target.

Success requires business code 200 and a non-empty safe `data.task_id`:

```json
{
  "task_id": "sample-data-task",
  "operation": "linkedin_company_information_by-url",
  "status": "submitted"
}
```

The action returns immediately after acceptance. It does not poll or download. On uncertain submission, show `SubmissionUnknown` and retain the known task ID when available. A second manual run may create a new billable task; do not automatically resubmit.

### 7.3 Get Task Status

Input: `task_id` (required). Validate its shape before requesting `tasks-status` with form field `tasks_ids`. Require exactly one matching row in the response.

Map Running to `running`, Ready to `ready`, and Failed to `failed`. Return `task_id`, `status`, and `is_ready`. A failed task is a valid status result so a downstream Filter or Path can handle it; Get Task Results raises the task failure.

Known backend limitation: the inspected status implementation returns Running for an ID absent from its completed-results query. Therefore `running` is the upstream report, not independent proof that the task exists. Do not invent `not_found` from this response or treat failure to locate the ID on the first task-list page as proof of absence. Include the limitation in user help until the backend contract changes.

### 7.4 Get Task Results

Inputs: `task_id` (required), `output_mode` (`preview_and_file` default, or `file`), `max_records` (default 100, range 1–100), and optional `operation` to improve output-field discovery when the task ID comes from an external workflow.

1. Read task status within the shared deadline.
2. Running produces `TaskNotReady`; Failed produces `TaskFailed`.
3. Resolve a JSON download URL from `tasks-download` using `tasks_id` and `type=json`.
4. Validate the returned task ID and URL before any download.
5. File mode returns metadata and a dehydrated file reference without downloading the entire file in this action.
6. Preview mode reads at most 10 MiB, parses JSON/NDJSON using the established SDK contract, and returns at most the configured row limit and 1 MiB inline output.

Use response Content-Length when available and enforce a streaming byte counter when it is absent or unreliable. If preview exceeds the limit, return file-only metadata with `preview_status=too_large` and `truncated=true`; never return an empty preview as if it were a complete empty dataset. Malformed content remains an error.

```json
{
  "task_id": "sample-data-task",
  "status": "completed",
  "preview_status": "available",
  "record_count": 1,
  "returned_count": 1,
  "error_record_count": 0,
  "truncated": false,
  "records": [{ "name": "Example Company" }],
  "result_file": "sample-file-reference"
}
```

The file-reference string above is documentation notation only. Actual static app samples must omit `result_file` unless a valid safe sample file is provided; live output must use the platform's real dehydration pointer.

For bounded fully parsed responses, compute `completed`, `partial`, or `empty` and the full record counts before applying the preview row limit. All explicitly failed records produce `TaskFailed`. For file-only or oversized content, return `status=ready` and omit unknown record counts rather than claiming record-level success. `returned_count` always counts inline records, not total file records.

Output field keys for provider-specific records are generated from reviewed fixtures/schema when available. Always preserve arbitrary nested record data as JSON. If no record schema is available, expose stable metadata plus `records_json` and the file; do not imply that every nested field will be available as a typed Zapier mapping.

## 8. Files, Schema, and Runtime Boundaries

### 8.1 File hydration

Register `taskFile` in the App's `hydrators` map. Call `z.dehydrateFile(taskFile, { task_id })`; do not put credentials or legacy download URLs into dehydration inputData.

At hydration time, use current authData to resolve a fresh download URL, validate its environment/task scope, download with a strict size/time budget, and pass the stream to `z.stashFile`. Initially support JSON files up to 10 MiB and one 25-second hydration invocation. Return `ResultTooLarge` or a retrieval timeout for larger/slower files. The product help must state this initial limit. Larger exports require a later server-generated, limited-scope download URL or streaming integration that has been verified against Zapier constraints.

Because `z.request` participates in platform HTTP logging, test actual credential scrubbing for URL-embedded keys in a private run before marking file support live-ready. Explicitly remove known keys from application outputs/errors; output redaction alone is not proof that HTTP logs are safe. If the platform logs cannot be made safe, file support requires a backend download contract that avoids long-lived keys in URLs.

### 8.2 Schema handling

- Snapshot each environment independently and record source URL, retrieval time, schema version, SHA-256, operation IDs, and English UI normalization version in `schemas/provenance.json`.
- Fetch public schemas without credentials. Limit schema calls to 3 seconds each and share the operation deadline.
- Use a 5-minute best-effort cache inside a process, with single-flight refresh and environment-specific cache keys. Treat the runtime as stateless.
- Fall back to the matching last valid or bundled snapshot only on transient transport errors, 408, 429, or 5xx.
- A confirmed removed operation, 404 parameter schema, unsupported schema version, or incompatible field shape must fail without restoring stale availability.
- Do not add a hidden/default field merely because it exists in the raw schema. Copy the existing visible-field and protected-control rules.
- Handle a selector populated from a previous Zap step without requiring a live literal value during editor setup. Offer a validated JSON parameter object for dynamic operation selection and stable generic outputs; use full typed fields when a literal operation is selected.

### 8.3 No callback or durable polling in the initial bundle

The initial package makes no claim to wait for a long task in a single Action. In-memory maps and `z.cursor` are not durable job storage. Do not add a fake completion trigger based on a first-page task list ordered by creation time.

A future `run_data_task` action requires task-scoped callback registration, durable delivery/retry, reliable failure notification, backend idempotency, and a safe result-summary contract. Keep its action key distinct from `start_data_task`; changing an existing action from immediate submission to delayed completion would alter workflow semantics.

## 9. Build, Verification, and Release Commands

Run these from the project root after the corresponding scripts are implemented:

```powershell
npm ci
npm run typecheck
npm test
npm run check:language
npm run build:test
npm run build:production
npm run check:parity
npm run check:artifacts
npm run verify
npm run package:release
```

| Script | Required behavior |
|---|---|
| `typecheck` | Type-check shared code, both entries, and tests without output |
| `test` | Run deterministic unit/contract tests; no live API calls |
| `check:language` | Check authored text, decoded literals, normalized UI schemas, and compiled authored bundles |
| `build:test` / `build:production` | Bundle only the selected configuration and snapshot into the matching package |
| `check:parity` | Compare action keys, input/output schemas, auth fields, and shared source hashes with explicit allowed environment differences |
| `check:artifacts` | Inspect package allowlists, destinations, secret exclusions, source maps, relative imports, and standalone loading |
| `verify` | Run the above plus local CLI validation/build for both packages; do not deploy |
| `package:release` | Produce and verify two standalone source/package archives and two Zapier build archives |
| `snapshots:test` / `snapshots:production` | Refresh only the named environment with English UI normalization and provenance |
| `smoke:test` / `smoke:production` | Execute bounded, explicit credentialed checks for the named environment only |

Pin `zapier-platform-cli` and `zapier-platform-core` to 19.3.0 initially; npm metadata was checked on the document date. Record all other exact versions when initializing the project. Do not infer that a dependency with a lower minimum Node version changes Zapier's Node 22 runtime requirement.

Run the installed CLI from each actual package directory for:

```powershell
npm exec -- zapier-platform validate
npm exec -- zapier-platform build
```

The verifier must assert that the CLI resolves the intended package manifest and never accidentally builds the workspace root. Commands above are planned commands, not checks completed during this documentation task.

Keep deployment commands separate from verification. When deployment is part of the active task, run `register` and `push` from the specific package directory, verify its actual App ID, and keep the test App private. Never automatically promote or publish from a build script.

## 10. Test Matrix and Acceptance Gates

| Area | Required cases |
|---|---|
| Environment isolation | Exact test SERP path; all test hosts; all production hosts; schema and downloads cannot cross environments; no arbitrary URLs |
| Auth | SERP only; Web only; both; empty; invalid; expired; zero credits; empty history/list; a bad second credential cannot be hidden |
| Serialization | Form encoding; Unicode queries/URLs; boolean and numeric values; protected parameters; malformed JSON; dangerous object keys |
| Schema | Missing selector; dynamic selector; incompatible schema; transient fallback; explicit removal; English UI normalization; original wire enums |
| SERP | Each enabled engine's query field; real result fixture; no results; business error within HTTP 200; non-JSON; total deadline; output byte limit |
| Task submission | Valid acceptance; no task ID; mismatch; pre-submit validation; timeout after possible acceptance; no implicit resubmit |
| Task status | Running/Ready/Failed; duplicate or absent matching row; unsupported status; unknown-ID upstream limitation |
| Results | Ready; not ready; failed; JSON and NDJSON; partial; all-error; empty; row truncation; byte truncation; file-only unknown counts |
| File | Fresh URL lookup; allowed origin/path/task/type; credential rejection from pointer; redirect rejection; byte limit; stream failure; expired credentials |
| Language/data | English source and UI; decoded Chinese UI literals rejected; multilingual payload data survives actual serializer/normalizer/file path |
| Packaging | Both archives load outside the repository; no source path escape; matching runtime dependency; distinct app IDs; no .env or research docs |
| Replay | Read-only retry is safe; unknown mutation outcome remains explicit; no claim of exactly-once behavior without backend support |

Acceptance levels must remain distinct:

1. **Document complete:** All user requirements mapped, endpoint evidence recorded, no unresolved design choice disguised as implemented behavior.
2. **Local packages complete:** Both independent artifacts pass unit/contract, language, parity, build, and load checks.
3. **Test App verified:** Real private Zapier execution uses test services only; auth, schema, four actions, file behavior, and log redaction verified.
4. **Production App verified:** Equivalent bounded production evidence exists; successful test-environment calls alone do not qualify.
5. **Public submission ready:** Current platform checks and public metadata requirements satisfied.
6. **Published:** Zapier has actually approved/listed the production integration.

## 11. Task-by-Task Implementation Worklist

Each task ends with targeted verification and a review of changed files. Do not commit automatically merely because a checklist step is complete; commit and deployment actions follow the active user request. No task requires a new branch or worktree.

### Task 1: Establish the workspace and two manifests

Files: root `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`; both package manifests; `test/app.test.ts`.

- [ ] Check `git branch --show-current` in the repository; expected `main`.
- [ ] Record current changes and preserve files outside the Zapier directory.
- [ ] Create npm workspaces for `thordata-zapier` and `thordata-zapier-testenv`, with exact core/CLI pins and Node 22 tooling.
- [ ] Make each manifest name unique, version `0.1.0`, ESM, and entry `dist/index.js`.
- [ ] Write a failing manifest test before adding the minimum package setup.
- [ ] Run `npm test -- test/app.test.ts`; expected both package identities and entry paths pass.

Manifest-test assertion to implement:

```ts
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['thordata-zapier', 'thordata-zapier-testenv'])('defines the %s package', (name) => {
  const manifest = JSON.parse(readFileSync(`${name}/package.json`, 'utf8'));
  expect(manifest.name).toBe(name);
  expect(manifest.main).toBe('dist/index.js');
  expect(manifest.type).toBe('module');
  expect(manifest.dependencies['zapier-platform-core']).toBe('19.3.0');
});
```

### Task 2: Implement immutable environment configuration and bundling

Files: `src/config/types.ts`, `src/app.ts`, both `src/environment.ts` and `src/index.ts`, `scripts/build.mjs`, `test/environment.test.ts`.

- [ ] Define the EnvironmentConfig contract from section 5 and explicit constants for each environment.
- [ ] Add tests for every route, especially the unusual test SERP path, before using the configuration in requests.
- [ ] Build the App through a factory and export it from each package entry point.
- [ ] Bundle shared code into two independent outputs with their own snapshots; prohibit importing both environments into one artifact.
- [ ] Run `npm test -- test/environment.test.ts` and both build scripts.
- [ ] Import each built entry in a clean Node process and check its environment identity and version. Full action registration is verified after Tasks 6–8; no placeholder actions should be shipped to satisfy this early check.

An exact endpoint assertion must be present, not just a host substring check:

```ts
import { expect, it } from 'vitest';
import { environment as testEnvironment } from '../thordata-zapier-testenv/src/environment.js';
import { environment as productionEnvironment } from '../thordata-zapier/src/environment.js';

it('keeps the test and production SERP endpoints distinct', () => {
  expect(new URL(testEnvironment.serpPath, testEnvironment.scraperOrigin).href)
    .toBe('http://serp-dev-test.thordata.com/request_testasdadsa');
  expect(new URL(productionEnvironment.serpPath, productionEnvironment.scraperOrigin).href)
    .toBe('https://scraperapi.thordata.com/request');
});
```

### Task 3: Build request, deadline, error, and redaction boundaries

Files: `src/http/request.ts`, `src/http/errors.ts`, `src/http/redaction.ts`, `test/http.test.ts`, `test/support/mock-transport.ts`.

- [ ] Mock all network traffic and fail tests on an unregistered request.
- [ ] Write failing tests for HTTP 200 with business auth failure, wrong response type, disallowed redirect, and deadline exhaustion.
- [ ] Implement environment-scoped request helpers using `z.request` and remaining-time calculation.
- [ ] Implement the explicit error map from section 6 and avoid appending raw upstream messages.
- [ ] Ensure mutable submission helpers never introduce retry loops; control core's 429 behavior explicitly.
- [ ] Test that errors, log arguments, outputs, and encoded forms never expose supplied credentials.
- [ ] Run `npm test -- test/http.test.ts`; expected all mocked cases pass without network access.

Secret-redaction test inputs must include both the raw key and `encodeURIComponent(key)`, plus a URL containing `api_key`, rather than testing only the word `password`.

### Task 4: Implement Custom Auth

Files: `src/authentication.ts`, `test/authentication.test.ts`, both `.env.example` files.

- [ ] Define the exact three auth fields from section 6 with English help text and credential-location links.
- [ ] Write failing tests for each credential combination and the case where one credential succeeds but the other fails.
- [ ] Implement the two read-only tests against the selected environment, interpreting success codes 0 and 200 separately.
- [ ] Return only non-secret connection information and validate an empty-account response as success.
- [ ] Create empty environment example files with distinct test/production variable names and no actual secrets.
- [ ] Run `npm test -- test/authentication.test.ts`.

The two example files must document `THORDATA_TEST_SERP_API_KEY` / `THORDATA_TEST_WEB_DATA_API_TOKEN` and `THORDATA_PRODUCTION_SERP_API_KEY` / `THORDATA_PRODUCTION_WEB_DATA_API_TOKEN` respectively. Smoke tooling maps those values to authData; the deployed App receives authData from Zapier connections, not from developer environment files.

### Task 5: Implement schema discovery and English presentation

Files: `src/schema/*`, `src/web-scraper/catalog.ts`, both `schemas/*`, `scripts/update-snapshots.mjs`, `test/schema.test.ts`.

- [ ] Capture each environment's public schema separately; record actual retrieval results and provenance.
- [ ] Use the seven-operation allowlist and discovered SERP keys; do not open the entire scraper catalog.
- [ ] Write tests for English field fallback, non-English upstream labels, original enum values, and unsupported schema versions.
- [ ] Implement the field mapping, bounded cache, and transient-only fallback policy.
- [ ] Add the editor behavior for literal versus runtime-mapped operation selectors.
- [ ] Run `npm test -- test/schema.test.ts` and the language scan on generated presentation metadata.

If the test schema service is unavailable, use an existing test-environment snapshot only after its provenance is recorded and its structure is verified. Mark live refresh unverified. Do not copy the production snapshot into the test directory to make the build appear complete.

### Task 6: Implement Run Search

Files: `src/serp/parameters.ts`, `src/serp/results.ts`, `src/creates/run-search.ts`, `src/samples/actions.ts`, `test/parameters.test.ts`, `test/run-search.test.ts`.

- [ ] Write contract cases for the primary query fields `q`, `text`, `url`, `product_id`, and `author_id`.
- [ ] Implement visible defaults, schema validation, safe extra parameters, and protected source/output controls.
- [ ] Map one representative real fixture per enabled engine family; retain complete bounded raw JSON.
- [ ] Verify zero results, multilingual content, business errors, malformed content, and aggregate byte limits.
- [ ] Register `run_search` with matching sample/outputFields and an engine selector.
- [ ] Run `npm test -- test/parameters.test.ts test/run-search.test.ts`.

Do not infer that a transport timeout means the upstream did not charge the request. Do not retry searches automatically merely to hide the 30-second platform constraint.

### Task 7: Implement task submission and status actions

Files: `src/web-scraper/parameters.ts`, `src/creates/start-data-task.ts`, `src/creates/get-task-status.ts`, `test/start-data-task.test.ts`, `test/get-task-status.test.ts`.

- [ ] Write request-shape tests for all seven operations, including required input and enum types.
- [ ] Implement one submission only, form-encoded parameter arrays, source markers, and task ID validation.
- [ ] Test uncertainty after the server may have accepted the task; assert exactly one builder request was made.
- [ ] Implement single-task state lookup, exact row matching, and the three documented state mappings.
- [ ] Document the unknown-ID limitation and preserve Failed as a status result.
- [ ] Run `npm test -- test/start-data-task.test.ts test/get-task-status.test.ts`.

### Task 8: Implement result retrieval and file hydration

Files: `src/web-scraper/results.ts`, `src/creates/get-task-results.ts`, `src/hydrators/task-file.ts`, `test/get-task-results.test.ts`, `test/task-file.test.ts`.

- [ ] Write tests for not-ready and failed tasks before implementing result download.
- [ ] Add strict URL origin/path/task/type validation and reject credential-bearing URLs from outputs.
- [ ] Implement the preview/file modes, streaming byte limits, JSON/NDJSON parsing, and status/count semantics.
- [ ] Register a top-level file hydrator and verify that its pointer contains task_id but no key or URL.
- [ ] Exercise row truncation, oversized preview fallback, malformed content, partial/all-error records, and fresh URL lookup during hydration.
- [ ] Run `npm test -- test/get-task-results.test.ts test/task-file.test.ts`.

File mode must not download content during the initial Action. Tests must count requests to prove that deferred download occurs only when the hydrator executes.

### Task 9: Enforce language, Unicode preservation, and feature parity

Files: `scripts/check-language.mjs`, `scripts/check-parity.mjs`, `test/unicode.test.ts`, `test/artifact.test.ts`.

- [ ] Add source-scan fixtures that represent invalid authored non-English UI text without embedding that text in application source.
- [ ] Check both raw text and decoded literals so escape sequences cannot bypass the rule.
- [ ] Run the multilingual round-trip through request serialization, each relevant normalizer, and file output.
- [ ] Compare both App definitions using the explicit identity/endpoint/schema difference allowlist.
- [ ] Fail parity if an action or required field exists in only one package.
- [ ] Assert that both final App definitions contain exactly `run_search`, `start_data_task`, `get_task_status`, and `get_task_results` as visible actions.
- [ ] Run `npm run check:language`, `npm run check:parity`, and `npm test -- test/unicode.test.ts`.

### Task 10: Produce standalone artifacts and complete local validation

Files: `scripts/check-artifacts.mjs`, `scripts/package-release.mjs`, `scripts/verify.mjs`, both `.zapierignore` files, package allowlists, `test/artifact.test.ts`.

- [ ] Define release allowlists; exclude `.env`, `.zapierapprc`, credentials, evidence, historical research, test fixtures, node_modules, and unrelated source maps.
- [ ] Build and stage each package separately under `artifacts/`.
- [ ] Generate and verify each standalone lockfile, then run `npm ci` and import the package outside the source checkout path.
- [ ] Validate/build with the pinned CLI from each staged package; record all errors and warnings.
- [ ] Inspect unpacked archives and actual outbound endpoint definitions, not merely package names.
- [ ] Run `npm run verify` and `npm run package:release`.

Expected artifacts: two versioned package/source archives, two distinct Zapier build archives, a SHA-256 manifest, environment IDs, and verification reports. Artifact names include the package name and version so copying a test artifact over a production artifact cannot happen by name collision.

### Task 11: Write English package documentation and live test procedures

Files: both `README.md`, `PRIVACY.md`, `CHANGELOG.md`, `LICENSE`; `scripts/smoke.mjs`, `scripts/check-docs.mjs`.

- [ ] Document connection fields, supported operations, exact task lifecycle, pending/failed behavior, initial size limits, and billing on execution.
- [ ] Document the test environment prominently in its README; keep production help free of test API endpoints.
- [ ] Add two workflows: scheduled SERP to a destination, and task submission followed by delayed status/result retrieval.
- [ ] State that a fixed Delay cannot guarantee completion; a not-ready result must be retried using the same task ID, not by repeating submission.
- [ ] Define bounded smoke modes for auth, schema, SERP, each operation, status, result, and file; never enable paid smoke calls in ordinary unit tests.
- [ ] Check docs and sample field names against both actual App definitions.

Smoke evidence belongs in ignored `evidence/test/` and `evidence/production/` directories. Store only sanitized summaries: package/version, date, endpoint environment, case name, duration, status, and safe task ID. Do not store real datasets, credentials, signed URLs, or logs containing them in Git.

### Task 12: Verify private deployment and prepare production listing

Files: each package's locally registered `.zapierapprc`; environment-specific evidence; English publishing notes.

- [ ] Verify which account owns each real Zapier App ID before registering or pushing in the deployment phase.
- [ ] Deploy the test package privately and verify all four actions through enabled Zaps using test credentials.
- [ ] Inspect private HTTP logs for credential scrubbing, including legacy download URLs.
- [ ] Deploy the production package privately and perform bounded production validation separately.
- [ ] Keep test and production connections separate; do not migrate one App's users into the other.
- [ ] Prepare public metadata, support documentation, test account, and current platform checks for the production App only.

Current publishing checks require at least three users with live successful Zaps and a live successful Zap for every visible action/trigger/search. Editor tests alone do not satisfy this. Public submission and approval are separate from shipping the package source.

## 12. Current Evidence, Limitations, and Follow-up Work

### Verified during research/document preparation

- The concrete repository is on `main`; no worktree was created.
- The existing n8n test package defines the exact HTTP test hosts and unusual SERP path in section 5.
- The production SERP schema returned 34 engines and the public Web Scraper catalog returned 104 operations during earlier read-only research.
- The production SDK-specific operation list returned 404 during that research.
- Both test-host HTTPS probes failed certificate validation on the document date. No certificate checks were bypassed.
- npm metadata reports CLI/core 19.3.0; the CLI requires Node >=22.
- Local backend code exposes credential-bearing task-list/download fields, and its state lookup has the unknown-ID limitation described above.
- Bright Data has a publicly listed generic website action and a separate result-download action.

### Must be demonstrated during implementation

Production/test credential compatibility, read-only auth endpoint availability, enabled-engine latency, exact real record shapes, hosted test-network access, file-download limits, URL credential log redaction, and independent package installation are not established by this document.

If one of these checks fails, record the actual failure and complete independent local work. Do not use a production fallback, an invented app ID, a fabricated result sample presented as live data, or a disabled TLS check to hide it.

### Separate extension after the initial packages

A reliable one-action asynchronous experience requires backend work outside the current package-only implementation scope: task-specific callback binding, durable completion/failure delivery, idempotency across retries, and a small safe results endpoint. A completion trigger additionally requires completion-ordered pagination or a proper subscribe/unsubscribe API. These are explicit follow-up capabilities, not unfinished functions to leave in the initial code.

## 13. Sources and Implementation References

Official platform references, checked 2026-11-20:

- [CLI and runtime](https://docs.zapier.com/integrations/build-cli/overview)
- [TypeScript integration guide](https://docs.zapier.com/integrations/build-cli/typescript-integrations)
- [HTTP requests and middleware](https://docs.zapier.com/integrations/build-cli/making-http-requests)
- [Dynamic choices](https://docs.zapier.com/integrations/build-cli/dynamic-dropdowns)
- [Input fields](https://docs.zapier.com/integrations/build-cli/input-fields)
- [Response contracts](https://docs.zapier.com/integrations/build/response-types)
- [Execution and payload constraints](https://docs.zapier.com/integrations/build/operating-constraints)
- [File hydration](https://docs.zapier.com/integrations/build-cli/hydration)
- [Callback API](https://docs.zapier.com/integrations/build-cli/core#zgeneratecallbackurl)
- [Publishing requirements](https://docs.zapier.com/integrations/publish/integration-publishing-requirements)
- [Publishing checks](https://docs.zapier.com/integrations/publish/integration-checks-reference)
- [Bright Data App](https://zapier.com/apps/bright-data/integrations)

Local evidence and reusable logic:

- [Production endpoints](n8n/n8n-nodes-thordata/endpoints.ts)
- [Test endpoints](n8n/n8n-nodes-thordata-testenv/endpoints.ts)
- [Test SERP schema URL](n8n/n8n-nodes-thordata-testenv/nodes/Thordata/schema-client.ts)
- [SERP parameter semantics](n8n/n8n-nodes-thordata/nodes/Thordata/request.ts)
- [SERP response normalization](n8n/n8n-nodes-thordata/nodes/Thordata/response.ts)
- [Web Scraper lifecycle](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-execute.ts)
- [Web Scraper result parsing](n8n/n8n-nodes-thordata/nodes/Thordata/web-scraper-result.ts)
- [SDK fetch implementation](sdk/thordata-javascript/src/index.js)
- [Credential resolution](api/acen-web-homepage-api/controller/mcpAuth.go)
- [Read-only SERP auth candidate](api/acen-web-homepage-api/controller/mcpSerp.go)
- [Task status/download controllers](api/acen-web-homepage-api/controller/OpenApiV2.go:3014)
- [Task listing fields and ordering](api/acen-web-homepage-api/models/WebScraperTaskResult.go:757)

## 14. Document Self-Review

- [x] R01–R11 are mapped to architecture, tasks, and acceptance evidence.
- [x] Both packages have concrete names, paths, endpoints, and isolated identities.
- [x] English-only authored code and multilingual data preservation are separate rules.
- [x] Initial four-action scope is separated from backend-dependent asynchronous extensions.
- [x] Known upstream gaps are stated as limitations, not invented implemented behavior.
- [x] Source reuse does not require editing sibling SDKs or backend services.
- [x] Verification, live testing, deployment, and public approval have distinct completion levels.
- [x] This document does not claim that planned build or integration tests have already passed.
