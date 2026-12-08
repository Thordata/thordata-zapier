import { describe, expect, it } from 'vitest';
import { buildSerpParameters } from '../src/serp/parameters.js';
import { buildWebParameters } from '../src/web-scraper/parameters.js';
import type { EngineSchema, FieldSchema, WebSchema } from '../src/schema/types.js';

const field = (key: string, more: Partial<FieldSchema> = {}): FieldSchema => ({ key, label: key, type: 'string', visible: true, required: false, ...more });
const engine: EngineSchema = { key: 'google', name: 'Google', queryField: 'q', fields: [field('q', { required: true }), field('gl', { default: 'us', choices: { us: 'United States', gb: 'United Kingdom' } }), field('device', { visible: false, default: 'desktop' })] };
describe('SERP parameter validation', () => {
  it.each(['q', 'text', 'url', 'product_id', 'author_id'])('uses the schema primary query %s and preserves Unicode', key => {
    const query = String.fromCodePoint(0x4e2d, 0x6587, 0x1f680);
    const selected = { ...engine, queryField: key, fields: [field(key, { required: true })] };
    expect(buildSerpParameters(selected, { [key]: query })).toMatchObject({ [key]: query, engine: 'google', isjson: 1, json: '1' });
    expect(() => buildSerpParameters(selected, {})).toThrow(/required/i);
  });
  it('applies visible defaults and extra overrides without injecting hidden defaults', () => {
    expect(buildSerpParameters(engine, { q: 'query' }, '{"gl":"gb"}')).toEqual({ q: 'query', gl: 'gb', engine: 'google', isjson: 1, json: '1' });
  });
  it('rejects invalid enums, malformed JSON, dangerous keys, and protected parameters', () => {
    expect(() => buildSerpParameters(engine, { q: 'query', gl: 'invalid' })).toThrow();
    for (const extra of ['{', '[]', '{"__proto__":{}}', '{"api_key":"secret"}', '{"engine":"bing"}', '{"Origin":"elsewhere"}', '{"platform":"x"}', '{"api-source":"x"}']) {
      expect(() => buildSerpParameters(engine, { q: 'query' }, extra)).toThrow();
    }
  });
  it('serializes multi-selects and JSON fields while retaining JSON mode semantics', () => {
    const selected = { ...engine, fields: [...engine.fields, field('cr', { wireType: 'array', choices: { us: 'US', gb: 'UK' } }), field('filter', { wireType: 'object' })] };
    expect(buildSerpParameters(selected, { q: 'query', cr: ['us', 'gb'], filter: '{"color":"red"}' }, { json: '5' })).toMatchObject({ cr: 'countryUS|countryGB', filter: '{"color":"red"}', json: '5', render_js: true, isjson: 1 });
  });
  it('supports the upstream Light JSON output mode', () => {
    expect(buildSerpParameters(engine, { q: 'query' }, { json: '4' })).toMatchObject({ json: '4', isjson: 1 });
  });
  it('rejects nested unsafe JSON keys and cyclic values', () => {
    const selected = { ...engine, fields: [...engine.fields, field('filter', { wireType: 'object' })] };
    const cycle: Record<string, unknown> = {}; cycle.self = cycle;
    expect(() => buildSerpParameters(selected, { q: 'query', filter: cycle })).toThrow();
    expect(() => buildSerpParameters(selected, { q: 'query', filter: '{"nested":{"constructor":"unsafe"}}' })).toThrow();
  });
  it('omits fields when their schema condition is not active', () => {
    const selected = { ...engine, fields: [...engine.fields, field('store'), field('season_id', { required: true, showWhen: { field: 'store', operator: 'equals' as const, values: ['tv'] } })] };
    expect(buildSerpParameters(selected, { q: 'query', store: 'movies', season_id: '1' })).not.toHaveProperty('season_id');
    expect(() => buildSerpParameters(selected, { q: 'query', store: 'tv' })).toThrow(/required/i);
  });
  it('enforces required alternatives and mutually exclusive fields', () => {
    const selected: EngineSchema = { key: 'google_news', name: 'News', queryField: 'q', fields: [field('q'), field('topic')], validationRules: [{ type: 'required_any_of', fields: ['q', 'topic'] }, { type: 'mutually_exclusive', fields: ['q', 'topic'] }] };
    expect(() => buildSerpParameters(selected, {})).toThrow();
    expect(() => buildSerpParameters(selected, { q: 'a', topic: 'b' })).toThrow();
    expect(buildSerpParameters(selected, { topic: 'b' })).toMatchObject({ topic: 'b' });
  });
  it('protects the source platform marker',()=> {
    expect(()=>buildSerpParameters(engine,{q:'query'},{source_platform:'another'})).toThrow();
  });
  it('ignores invalid inactive fields and respects extra controlling values',()=> {
    const selected = {...engine,fields:[...engine.fields,field('trend',{default:'gainers'}),field('index_market',{choices:{us:'United States'},showWhen:{field:'trend',operator:'equals' as const,values:['indices']}})]};
    expect(buildSerpParameters(selected,{q:'query',index_market:'invalid'})).not.toHaveProperty('index_market');
    expect(()=>buildSerpParameters(selected,{q:'query',index_market:'invalid'},{trend:'indices'})).toThrow();
  });
  it('preserves a valid multilingual location without synthesizing an incompatible UULE',()=> {
    const location = String.fromCodePoint(0x4e2d,0x6587);
    const selected = {...engine,fields:[...engine.fields,field('location',{choices:{[location]:location}})]};
    expect(buildSerpParameters(selected,{q:'query',location})).toMatchObject({location});
    expect(buildSerpParameters(selected,{q:'query',location})).not.toHaveProperty('uule');
  });
});

describe('Web Scraper parameters', () => {
  const schema: WebSchema = { id: 'youtube_video-post_by-explore', name: 'YouTube', host: 'youtube.com', fields: [field('url', { required: true }), field('all_tabs', { choices: { true: 'True', flase: 'False' } })] };
  it('preserves misspelled upstream enum values', () => {
    expect(buildWebParameters(schema, { url: 'https://youtube.com/example', all_tabs: 'flase' }).all_tabs).toBe('flase');
    expect(() => buildWebParameters(schema, { url: 'https://youtube.com/example', all_tabs: 'false' })).toThrow();
  });
  it('rejects unknown fields and unsafe URLs before submission', () => {
    for (const values of [{ url: 'javascript:alert(1)' }, { url: 'https://user:secret@example.com' }, { url: 'https://example.com', spider_name: 'other.com' }, {}]) expect(() => buildWebParameters(schema, values)).toThrow();
  });
  it('requires strings for Web Scraper text parameters', () => {
    const keyword = { ...schema, fields: [field('keyword', { required: true })] };
    expect(() => buildWebParameters(keyword, { keyword: false })).toThrow();
  });
  it('preserves numeric wire types and requires positive whole counts', () => {
    const numeric: WebSchema = { ...schema, fields: [field('page_turning', { type: 'number', required: true }), field('num_of_posts')] };
    expect(buildWebParameters(numeric, { page_turning: '2', num_of_posts: 5 })).toEqual({ page_turning: 2, num_of_posts: '5' });
    for (const count of [0, -1, 1.5, 'no']) expect(() => buildWebParameters(numeric, { page_turning: count })).toThrow();
  });
  it('omits conditional fields when their condition is not active', () => {
    const conditional: WebSchema = { ...schema, fields: [field('mode', { required: true }), field('url', { required: true, showWhen: { field: 'mode', operator: 'equals' as const, values: ['url'] } }), field('keyword', { required: true, showWhen: { field: 'mode', operator: 'equals' as const, values: ['keyword'] } })] };
    expect(buildWebParameters(conditional, { mode: 'keyword', keyword: 'thor' })).toEqual({ mode: 'keyword', keyword: 'thor' });
    expect(buildWebParameters(conditional, { mode: 'url', url: 'https://example.com' })).toEqual({ mode: 'url', url: 'https://example.com' });
    expect(() => buildWebParameters(conditional, { mode: 'url' })).toThrow(/URL|url/);
    // A value for an inactive field is dropped instead of being submitted.
    expect(buildWebParameters(conditional, { mode: 'url', url: 'https://example.com', keyword: 'ignored' })).not.toHaveProperty('keyword');
  });
  it('honours schema defaults when resolving a condition', () => {
    const withDefault: WebSchema = { ...schema, fields: [field('mode', { default: 'keyword' }), field('keyword', { required: true, showWhen: { field: 'mode', operator: 'equals' as const, values: ['keyword'] } }), field('url', { showWhen: { field: 'mode', operator: 'equals' as const, values: ['url'] } })] };
    expect(buildWebParameters(withDefault, { keyword: 'thor' })).toEqual({ mode: 'keyword', keyword: 'thor' });
    expect(() => buildWebParameters(withDefault, {})).toThrow(/keyword/);
  });
});
