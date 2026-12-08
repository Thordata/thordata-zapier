# Live API Verification

Latest retest: 2026-11-21. Execution: local Node.js 22 with the official Zapier `createAppTester`, calling the fixed test and production Thordata APIs. Earlier observations below are retained as history.

The user authorized both credentials from the supplied local credential file. Values were loaded into memory for each process, never copied into application source, package configuration, or reports. An authored-file/evidence scan found no credential values.

## Retest After Credit Refill: 2026-11-21

The user confirmed that both tokens were refilled. The existing 0.2.0 bundles were retested without changing application code or credentials. Their bytes match the verified release-hOKKLT artifacts, whose checksums remain valid.

| Check | Test environment | Production environment |
|---|---|---|
| Read-only SERP and Web Data authentication | Passed | Passed |
| Google SERP search | Passed; Unicode query preserved | Passed; Unicode query preserved |
| New company-information task submission | Passed; returned a new task ID | Passed; returned a new task ID |
| New task completion and result download | Still running after about 10 minutes; final result request returned TaskNotReady | Passed; completed, one record, zero errors, deferred file pointer |

Test task ID: `59c23f77f75f4c6ab662a1f90504830b`. Production task ID: `8fb8fe9747a348339ffc8757affa228b`.

Each environment received one small search and one single-URL task submission. The same task IDs were reused for status/result checks; submissions were not repeated. The production result retrieval completed in about 3.2 seconds. Test and production search calls completed in about 6.4 and 3.6 seconds respectively. These individual timings are not service guarantees.

The earlier expired-plan and insufficient-credit blockers no longer occur for these calls. Credentials remain memory-only. A scan of 95 authored/evidence files found no credential values.

The final test result request started at 10:27:00 Asia/Shanghai, approximately 9 minutes 54 seconds after submission began, and returned TaskNotReady. The task was not cancelled or resubmitted. Successful test-environment completion/download remains unverified; the remote task can be inspected using the ID above. One ancillary test history request timed out at connection establishment, while repeated task-status requests succeeded and reported running. No application-code change or new release was needed for this retest.

## Earlier Results: 2026-11-20

| Check | Test environment | Production environment |
|---|---|---|
| Read-only SERP credential validation | Passed | Passed |
| Read-only Web Data credential validation | Passed | Passed |
| Google SERP search | Service rejected the request: plan expired | Passed; one projected result and preserved Unicode query |
| New Web Scraper task submission | Rejected: insufficient credits or inactive product entitlement | Rejected: insufficient credits or inactive product entitlement |
| Status of an existing successful task | Unavailable: account history is empty | Passed: ready |
| Existing task result download | Unavailable: no existing task and submission blocked | Passed: one record, completed, JSON preview and deferred file pointer |
| Existing failed task status | No historical task available | Passed: failed |
| Result request for an existing failed task | No historical task available | Correctly rejected with TaskFailed |
| Unknown task status | Upstream returned running, confirming its documented limitation | Not repeated |
| Result request for the unknown task | Correctly rejected with TaskNotReady | Not repeated |

The production search completed in approximately 3.7 seconds; the successful existing-result retrieval completed in approximately 4.7 seconds. These are individual observations, not latency guarantees. A test task-history request encountered a connection reset; one read-only retry succeeded and returned an empty history.

The two new-task submissions were rejected and returned no task IDs. No new remote Web Scraper task was reported as created by these tests. No package was renewed and no balance or account setting was changed.

## Issue Found and Fixed

The test SERP endpoint returned HTTP 200 with business code 400 and the known message `Package has expired !`. The adapter initially reported InvalidResponse. It now maps this response to SubscriptionExpired, with a fixed English message. Both spacing variants are covered by tests. The related known API-key quota message maps to UsageLimitExceeded.

The updated test bundle was exercised against the real endpoint and returned SubscriptionExpired as expected. Authentication remains valid; an expired plan does not incorrectly disconnect the account.

The full local verification passed 91 tests, type checking, language/parity checks, and both official structural builds. Updated packages are available in `artifacts/release-NYaBL1`; all seven checksum entries and the absence of credential values inside the six archives were independently verified.

## Earlier Limits and Current Hosted Limitations

- The prior balance and expired-plan restrictions are superseded by the retest above.
- These tests cover a small Google query and a company-information operation, not every configured engine and operation with paid requests.
- The deferred file pointer was created and the source file downloaded for preview. Upload to Zapier's hosted file storage was not exercised: local testing has no hosted RPC/upload context.
- No Zapier App was registered, deployed, or published. Hosted editor behavior, enabled Zaps, and hosted HTTP-log inspection remain separate checks.

Sanitized per-call records are stored locally under `evidence/test/live-verification.jsonl` and `evidence/production/live-verification.jsonl`. They contain outcomes, durations, counts, and safe task IDs, not collected records, credentials, or signed file URLs.
