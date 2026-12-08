import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const environment = process.argv[2];
if (!['test', 'production'].includes(environment)) throw new Error('Select test or production explicitly.');
const suffix = environment === 'test' ? '-testenv' : '';
const origin = environment === 'test' ? 'http://api-dev-test.thordata.com' : 'https://api.thordata.com';
const output = path.join(root, `thordata-zapier${suffix}`, 'schemas');
const sibling = path.join(root, '..', 'n8n', `n8n-nodes-thordata${suffix}`, 'nodes', 'Thordata');
const moduleResult = await build({ entryPoints: [path.join(root, 'src/schema/snapshot-tools.ts')], bundle: true, platform: 'node', format: 'esm', write: false });
const schema = await import(`data:text/javascript;base64,${Buffer.from(moduleResult.outputFiles[0].text).toString('base64')}`);
// Artifact digests are computed over LF-normalized text so a working copy that
// still holds CRLF files from before `.gitattributes` verifies as well.
const normalizeEol = value => typeof value === 'string' ? value.replaceAll('\r\n', '\n') : JSON.stringify(value);
const hash = value => createHash('sha256').update(normalizeEol(value)).digest('hex');
const sources = [];
const siblingSerp = async () => JSON.parse(await readFile(path.join(sibling, 'serp-schema.snapshot.json'), 'utf8'));
const existingWeb=JSON.parse(await readFile(path.join(output,'web-scraper.json'),'utf8'));

async function capture(endpoint, fallback, fallbackFile, validate, rollout404=false) {
  const sourceUrl = new URL(endpoint, origin).href;
  const attemptedAt = new Date().toISOString();
  let payload;
  let live = true;
  let failure;
  try {
    const response = await fetch(sourceUrl, { signal: AbortSignal.timeout(10_000), redirect: 'error' });
    if (!response.ok) throw { status: response.status };
    payload = await response.json();
    if (schema.isTransientSchemaError({ status: payload?.code })) throw { status: payload.code };
  } catch (error) {
    const transient = error?.name === 'TimeoutError' || schema.isTransientSchemaError(error);
    if(endpoint==='/web-scraper/sdk/operations'&&!(rollout404&&error?.status===404))throw new Error('The SDK catalog must be captured live; stale membership cannot be substituted.');
    if (!transient && !(rollout404&&error?.status===404)) throw new Error(`Schema capture failed without an eligible fallback: ${endpoint}`);
    live = false;
    failure = error?.name === 'TimeoutError' ? 'timeout' : String(error?.status ?? error?.cause?.code ?? error?.code ?? 'transport');
    payload = await fallback();
  }
  if(endpoint==='/web-scraper/sdk/operations'&&live&&payload?.data?.resource!=='web_scraper_sdk')throw new Error('The SDK catalog returned an unexpected resource.');
  validate(payload);
  const normalized = schema.englishSnapshot(payload);
  validate(normalized);
  const provenance = { sourceUrl, attemptedAt, retrievedAt: live ? new Date().toISOString() : null, liveRefreshVerified: live, schemaVersion: payload.data.schema_version, sourceSha256: hash(payload), ...(live ? {} : { fallbackFile, fallbackReason: failure, fallbackCaptureTime: 'Unknown; preserved from an existing matching-environment snapshot.' }) };
  sources.push(provenance);
  return normalized;
}

const [serpResult, operationsResult] = await Promise.allSettled([
  capture('/serp/playground/schema?lang=en', siblingSerp, `n8n-nodes-thordata${suffix}/nodes/Thordata/serp-schema.snapshot.json`, schema.normalizeSerpSchema),
  capture('/web-scraper/sdk/operations', async () => existingWeb.operations, `thordata-zapier${suffix}/schemas/web-scraper.json`, schema.normalizeWebOperations,environment==='production'&&existingWeb.operations?.data?.resource==='web_scraper'),
]);
for (const result of [serpResult, operationsResult]) if (result.status === 'rejected') throw result.reason;
const serp = serpResult.value;
const operations = schema.supportedOperationsSnapshot(operationsResult.value);
const available = schema.normalizeWebOperations(operations);
const parameterResults = await Promise.allSettled(available.map(async operation => [operation.id, await capture(
  `/web-scraper/schema/parameters?spider_id=${encodeURIComponent(operation.id)}`,
  async () => existingWeb.parameters[operation.id],
  `thordata-zapier${suffix}/schemas/web-scraper.json`,
  value => schema.normalizeWebSchema(value, operation.id,operation),
)]));
for (const result of parameterResults) if (result.status === 'rejected') throw result.reason;
const web = { operations, parameters: Object.fromEntries(parameterResults.map(result => result.value)) };
const serpText = `${JSON.stringify(serp, null, 2)}\n`;
const webText = `${JSON.stringify(web, null, 2)}\n`;
const provenance = { environment, generatedAt: new Date().toISOString(), englishUiNormalizationVersion: '1', schemaVersion: '1', operationIds: available.map(operation => operation.id), engineIds: schema.normalizeSerpSchema(serp).engines.map(engine => engine.key), sources: sources.sort((a, b) => a.sourceUrl.localeCompare(b.sourceUrl)), artifacts: { 'serp.json': { sha256: hash(serpText) }, 'web-scraper.json': { sha256: hash(webText) } } };
await mkdir(output, { recursive: true });
await writeFile(path.join(output, 'serp.json'), serpText, 'utf8');
await writeFile(path.join(output, 'web-scraper.json'), webText, 'utf8');
await writeFile(path.join(output, 'provenance.json'), `${JSON.stringify(provenance, null, 2)}\n`, 'utf8');
console.log(`${environment}: ${provenance.engineIds.length} engines, ${available.length} operations; ${sources.filter(source => source.liveRefreshVerified).length}/${sources.length} live sources verified.`);
