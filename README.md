# Thordata for Zapier

Live search results and structured web data inside your Zapier workflows — backed by Thordata's network of 100M+ IPs across 190+ countries.

This package targets the **production environment**. Test privately before submitting the App for public listing.

## Why teams use Thordata here

Thordata is compliance-first web data infrastructure. This app exposes two of its services to Zapier: the [SERP API](https://www.thordata.com/products/serp-api?op=cianna&from=blog) for live search engine results, and the Web Data API for [Web Scraper](https://www.thordata.com/products/web-scraper?op=cianna&from=blog) and [Webpage](https://www.thordata.com/products/webpage?op=cianna&from=Fahd) tasks that turn public pages into structured records.

What that buys you in a Zap:

- **Results as rows, not HTML to parse.** The [SERP API](https://www.thordata.com/products/serp-api?op=cianna&from=blog) returns common result rows plus bounded Raw Result JSON, so a downstream step maps fields instead of scraping markup.
- **Priced by the result.** [SERP API pricing](https://www.thordata.com/pricing/serpapi?op=cianna&from=techpilot) starts at 0.70 USD per 1,000 responses, and the connection test uses read-only calls that submit no paid searches.
- **Web data jobs outlive a single step.** A [Web Scraper](https://www.thordata.com/products/web-scraper?op=cianna&from=blog) or [Webpage](https://www.thordata.com/products/webpage?op=cianna&from=Fahd) task returns a Task ID immediately and keeps running remotely, so a workflow can submit, wait, and collect results later instead of hitting an execution limit.
- **Volume with an export path.** [Web Scraper API](https://www.thordata.com/products/web-scraper?op=cianna&from=blog) results come back as a preview, Records JSON, and a deferred JSON Result File for downstream steps.
- **A real network behind the requests.** Collection runs out of [100M+ residential IPs across 190+ countries](https://www.thordata.com/products/residential-proxies?op=cianna&from=techpilot) at 99.9% uptime, so a scheduled workflow keeps producing data when a page layout or a source changes.
- **Unicode-safe.** Chinese and other non-English queries and collected values are preserved end to end.
- **The same data outside Zapier.** Where a job belongs in code rather than a Zap, the [hosted MCP server](https://www.thordata.com/products/serp-api/mcp-server?op=cianna&from=mcp) serves the same search data to MCP clients.

Typical uses:

| What you want to keep an eye on | Service behind it |
|---|---|
| Ranking movement for a keyword set | [SERP API](https://www.thordata.com/products/serp-api?op=cianna&from=blog) |
| Competitor listings, prices and availability | [Web Scraper API](https://www.thordata.com/products/web-scraper?op=cianna&from=blog) |
| One page that keeps changing | [Webpage API](https://www.thordata.com/products/webpage?op=cianna&from=Fahd) |
| Collection that needs real user IPs at scale | [Residential proxies](https://www.thordata.com/products/residential-proxies?op=cianna&from=techpilot) |

New accounts get 500 free credits on sign-up, no credit card required — current tiers are on the [SERP API pricing page](https://www.thordata.com/pricing/serpapi?op=cianna&from=techpilot).

This app is built for public web data. It is not intended for accessing private or authenticated content, or for activity that conflicts with a site's terms.

## Connect an account

Create a connection with a recognizable Connection Name and at least one credential:

- **SERP API Key** is required for Run Search.
- **Web Data API Token** is required for the three data task actions.

Find credentials in your [Thordata dashboard](https://dashboard.thordata.com). These credential fields are independent. If the same account key supports both services, enter it explicitly in both fields. The connection test uses read-only history/list requests and does not submit paid searches or tasks. Zero balance is different from invalid authentication.

## Actions

| Action | Required inputs | Result |
|---|---|---|
| Run Search | Search Engine and its query fields | Common result rows and bounded Raw Result JSON |
| Start Data Task | Data Operation and its parameters | Task ID immediately after submission |
| Get Task Status | Task ID | running, ready, or failed |
| Get Task Results | Task ID | Preview, Records JSON, and a deferred JSON Result File |

Search engines and task fields are loaded from public schemas. Web data operations come from the backend-configured SDK catalog in its configured order. New supported text operations require no package release. This version supports JSON text tasks using /builder; video/audio operations are not displayed. English labels are generated when upstream presentation text is not English.

The SDK catalog is refreshed for each choices request and before task execution. Removed or disabled operations cannot be submitted from an old snapshot. A catalog outage stops execution instead of restoring stale membership. Field schemas may use a short cache, invalidated when catalog metadata changes.

During the production endpoint rollout, HTTP 404 may use this package's own legacy production snapshot only before the runtime has observed a successful SDK response. A successful empty list takes effect immediately. This exception never contacts test services or expands to the unrestricted public catalog. Refresh the production snapshot after the endpoint launches to retire legacy compatibility across cold starts.

**Run Search** offers Maximum Results from 1 to 100 (default 10). It limits common output rows, not upstream billing. Raw Result JSON preserves engine-specific content subject to the total inline size limit. Extra Parameters cannot replace credentials, endpoints, the engine, or protected output/source controls.

**Start Data Task** submits one input object. Include Error Records defaults to true. File Name defaults to the task identifier. Parameters JSON supports runtime-selected operations; its values override mapped task fields. The task continues remotely after the action returns.

**Get Task Results** offers Preview and File or File Only. Maximum Preview Records is 1 to 100 (default 100). Records JSON preserves nested data when a provider-specific field is not available for mapping.

## Task lifecycle and recovery

Use the returned Task ID in subsequent status/result steps. A scheduled workflow can submit a task, wait with Delay, check status, and retrieve results after the state is ready. A fixed delay does not guarantee completion. When you receive TaskNotReady, retry result retrieval with the same ID.

Failed is a valid status response. Result retrieval raises TaskFailed for an explicit failed task or a fully parsed result containing only error records. Mixed records return partial; a complete empty result returns empty. File-only output reports ready until record content is inspected.

The current upstream status endpoint can report running for an unknown task ID. Running alone does not independently establish existence. Use IDs returned by Start Data Task or your Thordata task history.

If submission returns SubmissionUnknown, check task history before submitting again. The service may already have accepted and charged for the task. Manual replays of submitting/search actions can create another charge. Status and result retrieval do not create new tasks.

## Limits and output

- Each invocation has a 25-second internal budget within Zapier's 30-second execution limit.
- Inline output is limited to 1 MiB. JSON file retrieval is initially limited to 10 MiB and the same execution time budget.
- Large previews return preview_status=too_large and a file reference. Files over 10 MiB still cannot be hydrated by this version; reduce the task or retrieve the export in Thordata.
- File Only defers download until a downstream step consumes JSON Result File.
- returned_count is the number of inline rows. record_count and error_record_count are omitted when not known.
- Chinese and other Unicode queries and collected values are preserved. Application UI and errors are English.
- Download addresses containing long-lived keys are kept internal. Do not expect a raw public download URL.

## Example workflows

1. Schedule by Zapier -> Run Search -> write result rows or Raw Result JSON to your destination.
2. Start Data Task -> Delay -> Get Task Status -> Filter for ready -> Get Task Results -> consume Records JSON or JSON Result File.

## Environment and development

API origin: `https://api.thordata.com`

SERP endpoint: `https://scraperapi.thordata.com/request`

Authenticated service URLs are fixed to the production environment and use HTTPS.

The archive is a standalone deployable package with dist/index.js, its runtime dependency, and a lockfile. Use Node.js 22 and install dependencies with npm ci. From this package directory, use the pinned Zapier Platform CLI to validate and build. Registration and push are separate deployment steps; this archive does not contain an App ID or credentials.

In the source workspace, shared implementation lives in src and this package supplies only its environment and schema snapshots. Run npm run verify from the workspace root to verify both variants. Use npm run smoke:production -- --action auth for a read-only credential check with the environment variables from .env.example. Paid actions require an explicit --allow-billable option and a JSON --input file.

## Deployment status

Local verification is not evidence of a hosted connection, successful paid execution, safe hosted HTTP logs, or public approval. Review the workspace STATUS.md and generated verification reports for the actual evidence. Public listing applies only to the production App.

## Support

See [Thordata documentation](https://doc.thordata.com) and [Zapier platform documentation](https://docs.zapier.com/integrations/build-cli/overview).
