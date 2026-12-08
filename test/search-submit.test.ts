import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { createRunSearch } from '../src/creates/run-search.js';
import { createStartDataTask } from '../src/creates/start-data-task.js';
import { environment } from '../thordata-zapier/src/environment.js';
const snapshots = {
  serp:JSON.parse(readFileSync('thordata-zapier/schemas/serp.json','utf8')),
  web:JSON.parse(readFileSync('thordata-zapier/schemas/web-scraper.json','utf8')),
};
snapshots.web.operations.data.resource='web_scraper_sdk';
it('searches with the engine query field and protected controls', async () => {
  const z = {request:vi.fn().mockResolvedValueOnce({status:200,data:snapshots.serp}).mockResolvedValueOnce({status:200,data:{organic:[{title:'Example',link:'https://example.com'}]}})};
  const result = await createRunSearch(environment,snapshots).operation.perform(z as never,{authData:{serp_api_key:'secret'},inputData:{engine:'google',q:'workflow'}} as never);
  expect(result.returned_count).toBe(1);
  const request = z.request.mock.calls[1][0];
  expect(request.url).toBe('https://scraperapi.thordata.com/request');
  expect(new URLSearchParams(request.body).get('q')).toBe('workflow');
  expect(new URLSearchParams(request.body).get('isjson')).toBe('1');
});
it('submits only once and returns the ID without polling', async () => {
  const op = 'linkedin_company_information_by-url';
  const z = {request:vi.fn().mockResolvedValueOnce({status:200,data:snapshots.web.operations})
    .mockResolvedValueOnce({status:200,data:snapshots.web.parameters[op]})
    .mockResolvedValueOnce({status:200,data:{code:200,data:{task_id:'task-1'}}})};
  const result = await createStartDataTask(environment,snapshots).operation.perform(z as never,{authData:{web_data_api_token:'secret'},inputData:{operation:op,url:'https://www.linkedin.com/company/example'}} as never);
  expect(result).toEqual({task_id:'task-1',operation:op,status:'submitted'});
  expect(z.request).toHaveBeenCalledTimes(3);
  const body = new URLSearchParams(z.request.mock.calls[2][0].body);
  expect(body.get('source_platform')).toBe('zapier');
  expect(JSON.parse(body.get('spider_parameters')!)).toEqual([{url:'https://www.linkedin.com/company/example'}]);
});
it('rejects invalid boolean values instead of coercing them to true', async () => {
  const z = {request:vi.fn()};
  await expect(createStartDataTask(environment,snapshots).operation.perform(z as never,{authData:{web_data_api_token:'secret'},inputData:{operation:'linkedin_company_information_by-url',include_errors:'invalid'}} as never)).rejects.toThrow();
  expect(z.request).not.toHaveBeenCalled();
});
