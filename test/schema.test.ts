import { afterEach, describe, expect, it, vi } from 'vitest';
import { normalizeSerpSchema } from '../src/schema/serp.js';
import { normalizeWebSchema } from '../src/schema/web-scraper.js';
import { createSchemaRepository } from '../src/schema/repository.js';
import { selectorKind } from '../src/schema/presentation.js';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { buildSerpParameters } from '../src/serp/parameters.js';

const id = 'youtube_video-post_by-explore';
const foreign = String.fromCodePoint(0x4e2d, 0x6587);
const field = { key: 'q', label: foreign, type: 'string', control: 'input', visible: true, required: true };
const serp = { code: 0, data: { schema_version: '1', audience: 'is_serp_old=0', categories: [{ key: 'google', name: 'Google', engines: [{ key: 'google', name: 'Search', query_field: 'q', groups: [{ fields: [field] }] }] }] } };
const metadata = { spider_id: id, spider_name: 'youtube.com', product_type: 'text', execution_path: '/builder' };
const operations = { code: 0, data: { schema_version: '1', resource: 'web_scraper_sdk', operations: [{ ...metadata, value: id, name: 'Explore' }] } };
const web = { code: 0, data: { schema_version: '1', resource: 'web_scraper', ...metadata, parameters: [
  { key: 'url', label: foreign, type: 'string', control: 'input', required: true, options: [], operators: [] },
  { key: 'all_tabs', label: foreign, type: 'options', control: 'select', required: false, options: [{ label: foreign, value: 'flase' }, { label: 'True', value: 'true' }], operators: [] },
], general_parameters: [], validation_rules: [], warnings: [] } };
const snapshots = { serp, web: { operations, parameters: { [id]: web } } };
afterEach(() => vi.useRealTimers());

describe('schema normalization', () => {
  it.each(['thordata-zapier', 'thordata-zapier-testenv'])('verifies the complete %s snapshot and hashes', folder => {
    const base = new URL(`../${folder}/schemas/`, import.meta.url);
    const serpText = readFileSync(new URL('serp.json', base), 'utf8');
    const webText = readFileSync(new URL('web-scraper.json', base), 'utf8');
    const provenance = JSON.parse(readFileSync(new URL('provenance.json', base), 'utf8'));
    const webData = JSON.parse(webText);
    const engines = normalizeSerpSchema(JSON.parse(serpText)).engines;
    expect(engines).toHaveLength(34);
    expect(new Set(engines.map(engine => engine.name)).size).toBe(34);
    for (const engine of engines) {
      const input = Object.fromEntries(engine.fields.filter(field => field.required).map(field => [field.key, field.choices ? Object.keys(field.choices)[0] : field.type === 'number' ? 1 : 'example']));
      expect(buildSerpParameters(engine, input).engine).toBe(engine.key);
    }
    expect(Object.keys(webData.parameters).sort()).toEqual([...provenance.operationIds].sort());
    for (const [operation, value] of Object.entries(webData.parameters)) expect(normalizeWebSchema(value, operation).fields.length).toBeGreaterThan(0);
    expect(provenance.sources).toHaveLength(provenance.operationIds.length+2);
    const lf = (text: string) => createHash('sha256').update(text.replaceAll('\r\n', '\n')).digest('hex');
    expect(provenance.artifacts['serp.json'].sha256).toBe(lf(serpText));
    expect(provenance.artifacts['web-scraper.json'].sha256).toBe(lf(webText));
  });
  it('uses English labels while preserving enum wire values', () => {
    expect(normalizeSerpSchema(serp).engines[0].fields[0].label).toBe('Search Query');
    const schema = normalizeWebSchema(web, id);
    expect(schema.fields[0].label).toBe('URL');
    expect(schema.fields[1].choices).toEqual({ flase: 'False', true: 'True' });
    expect(JSON.stringify(schema)).not.toContain(foreign);
  });
  it('rejects unsupported versions and incompatible fields', () => {
    const bad = structuredClone(serp);
    bad.data.schema_version = '2';
    expect(() => normalizeSerpSchema(bad)).toThrow(/schema/i);
    const badField = structuredClone(serp);
    badField.data.categories[0].engines[0].groups[0].fields[0].type = 'date';
    expect(() => normalizeSerpSchema(badField)).toThrow(/schema/i);
  });
  it('excludes an engine explicitly disabled by the live schema', () => {
    const disabled = structuredClone(serp) as any;
    disabled.data.categories[0].engines[0].enabled = false;
    expect(normalizeSerpSchema(disabled).engines).toEqual([]);
  });
  it('classifies missing, literal, and runtime mapped selectors without guessing an operation', () => {
    expect(selectorKind(undefined)).toBe('missing');
    expect(selectorKind('{{12345__operation}}')).toBe('dynamic');
    expect(selectorKind(id)).toBe('literal');
  });
});

describe('environment schema repository', () => {
  it('uses only its supplied environment and single-flights successful refreshes', async () => {
    const fetcher = vi.fn(async () => serp);
    const repository = createSchemaRepository('test', snapshots, fetcher, 'http://api-dev-test.thordata.com');
    const [a, b] = await Promise.all([repository.serp(), repository.serp()]);
    expect(a).toEqual(b);
    await repository.serp();
    expect(fetcher).toHaveBeenCalledExactlyOnceWith('http://api-dev-test.thordata.com/serp/playground/schema?lang=en');
  });
  it('falls back only for transient failures', async () => {
    for (const failure of [{ status: 503 }, { code: 'ECONNRESET' }, { status: 429 }]) {
      const repository = createSchemaRepository('test', snapshots, async () => { throw failure; }, 'http://api-dev-test.thordata.com');
      expect((await repository.serp()).engines).toHaveLength(1);
    }
    for (const failure of [{ status: 404 }, { status: 401 }, new Error('bad data')]) {
      const repository = createSchemaRepository('test', snapshots, async () => { throw failure; }, 'http://api-dev-test.thordata.com');
      await expect(repository.serp()).rejects.toThrow();
    }
  });
  it('does not resurrect an operation removed by a successful catalog response', async () => {
    vi.useFakeTimers();
    let removed = false;
    const repository = createSchemaRepository('test', snapshots, async url => {
      if (removed) return { ...operations, data: { ...operations.data, operations: [] } };
      return url.includes('/operations') ? operations : web;
    }, 'http://api-dev-test.thordata.com');
    await repository.web(id);
    removed = true;
    vi.advanceTimersByTime(300_001);
    expect(await repository.operations()).toEqual([]);
    await expect(repository.web(id)).rejects.toMatchObject({ code: 'OperationUnavailable' });
  });
  it('does not resurrect a missing parameter schema after a transient failure', async () => {
    let fail = false;
    const repository = createSchemaRepository('test', snapshots, async url => {
      if (url.includes('/operations')) return operations;
      throw { status: fail ? 503 : 404 };
    }, 'http://api-dev-test.thordata.com');
    await expect(repository.web(id)).rejects.toThrow();
    fail = true;
    await expect(repository.web(id)).rejects.toThrow();
  });
  it('bounds a stalled schema request to three seconds', async () => {
    vi.useFakeTimers();
    const repository = createSchemaRepository('test', snapshots, () => new Promise(() => {}), 'http://api-dev-test.thordata.com');
    const result = repository.serp();
    await vi.advanceTimersByTimeAsync(3_001);
    expect((await result).engines).toHaveLength(1);
  });
});
