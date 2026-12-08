import { expect, it } from 'vitest';
import { normalizeSearchResult } from '../src/serp/results.js';
import { parseTaskResults } from '../src/web-scraper/results.js';

it('preserves multilingual search data and normalizes provider fields', () => {
  const title = String.fromCodePoint(0x4e2d,0x6587);
  const result = normalizeSearchResult({ organic:[{ title,link:'https://example.com',snippet:title }] }, 'google', title, 10, 1048576, []);
  expect(result.records).toEqual([{ position:1,title,url:'https://example.com',snippet:title }]);
  expect(result.raw_result_json).toContain(title);
});
it('unwraps legacy search results and preserves task identifiers', () => {
  const result = normalizeSearchResult({ code:200,data:{ task_id:'id-1',result:{ organic:[] } } }, 'google','q',10,1048576,[]);
  expect(result.task_id).toBe('id-1');
  expect(result.records).toEqual([]);
});
it('rejects oversized aggregate search output', () => {
  expect(() => normalizeSearchResult({ organic:[{ title:'x'.repeat(1000) }] },'google','q',10,200,[])).toThrow();
});
it('parses NDJSON, counts before truncation, and reports partial data', () => {
  const result = parseTaskResults('{"name":"A"}\n{"error":"Unavailable"}',1,1048576,[]);
  expect(result).toMatchObject({ status:'partial',record_count:2,returned_count:1,error_record_count:1,truncated:true });
});
it('rejects malformed JSON and all-error results', () => {
  expect(() => parseTaskResults('not json',100,1048576,[])).toThrow();
  expect(() => parseTaskResults('[{"error":"Denied"}]',100,1048576,[])).toThrow();
});
it('removes secret fields without translating data', () => {
  const title = String.fromCodePoint(0x4e2d,0x6587);
  const result = parseTaskResults(JSON.stringify([{title,api_key:'secret',value:'secret'}]),100,1048576,['secret']);
  expect(result.records).toEqual([{title,value:'[redacted]'}]);
});
it('reports an empty array as a complete empty dataset', () => {
  expect(parseTaskResults('[]',100,1048576,[])).toMatchObject({status:'empty',record_count:0,returned_count:0,truncated:false});
});
