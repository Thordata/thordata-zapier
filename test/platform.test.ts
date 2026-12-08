import { afterEach,beforeAll,expect,it } from 'vitest';
import nock from 'nock';
import { createAppTester } from 'zapier-platform-core';
import production from '../thordata-zapier/src/index.js';
import testApp from '../thordata-zapier-testenv/src/index.js';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const {validateApp} = require('zapier-platform-core/src/tools/schema');
beforeAll(()=>nock.disableNetConnect());
afterEach(()=>{nock.cleanAll();});
it('passes the official application schema for both packages',()=> {
  expect(validateApp(production)).toEqual([]);
  expect(validateApp(testApp)).toEqual([]);
});

it.each([['production',production,'https://api.thordata.com'],['test',testApp,'http://api-dev-test.thordata.com']] as const)('runs status through the real platform in %s', async (_name,app,origin)=> {
  const scope = nock(origin).post('/api/web-scraper-api/tasks-status',body=>body.tasks_ids==='task-1').matchHeader('sign','web-secret')
    .reply(200,{code:200,data:[{task_id:'task-1',status:'Ready'}]});
  const tester = createAppTester(app);
  const result = await tester(app.creates.get_task_status.operation.perform,{authData:{web_data_api_token:'web-secret'},inputData:{task_id:'task-1'}});
  expect(result).toMatchObject({status:'ready',is_ready:true});
  expect(scope.isDone()).toBe(true);
});
it('registers exactly four actions and resolves the file hydrator',()=> {
  expect(Object.keys(production.creates).sort()).toEqual(['get_task_results','get_task_status','run_search','start_data_task']);
  expect(typeof production.hydrators.taskFile).toBe('function');
});
it('uses the real platform error boundary for invalid credentials',async()=> {
  nock('https://api.thordata.com').get('/mcp/serp/history').query({page:1,page_size:1}).reply(200,{code:401,msg:'upstream-secret'});
  await expect(createAppTester(production)(production.authentication.test,{authData:{serp_api_key:'upstream-secret',connection_name:'Test'}})).rejects.toThrow(/Authentication failed/);
});
it('creates a registered file dehydration pointer through the platform',async()=> {
  nock('https://api.thordata.com').post('/api/web-scraper-api/tasks-status').reply(200,{code:200,data:[{task_id:'task-1',status:'Ready'}]});
  nock('https://api.thordata.com').post('/api/web-scraper-api/tasks-download').reply(200,{code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?api_key=web-secret&task_id=task-1&type=json'}});
  const result = await createAppTester(production)(production.creates.get_task_results.operation.perform,{authData:{web_data_api_token:'web-secret'},inputData:{task_id:'task-1',output_mode:'file'}}) as Record<string,unknown>;
  expect(result.result_file).toEqual(expect.stringContaining('hydrate'));
  expect(JSON.stringify(result)).not.toContain('web-secret');
  expect(JSON.stringify(result)).not.toContain('api_key=');
});
it('returns a safe platform error for incompatible dynamic schema fields',async()=> {
  nock('https://api.thordata.com').get('/serp/playground/schema').query({lang:'en'}).reply(200,{code:0,data:{schema_version:'invalid'}});
  const fields = production.creates.run_search.operation.inputFields.find(field=>typeof field==='function');
  expect(typeof fields).toBe('function');
  const error = await createAppTester(production)(fields as never,{authData:{},inputData:{engine:'google',q:'private-query'}}).then(()=>null,error=>error);
  expect(error.message).toContain('schema');
  expect(error.message).not.toContain('private-query');
});
