import { expect, it, vi } from 'vitest';
import { createGetTaskStatus } from '../src/creates/get-task-status.js';
import { createGetTaskResults } from '../src/creates/get-task-results.js';
import { environment } from '../thordata-zapier/src/environment.js';
import { Readable } from 'node:stream';

const bundle = { authData:{ web_data_api_token:'secret' }, inputData:{ task_id:'task-1' } };
it.each([['Running','running',false],['Ready','ready',true],['Failed','failed',false]])('normalizes %s without creating tasks', async (wire,status,isReady) => {
  const z = { request:vi.fn(async () => ({status:200,data:{code:200,data:[{task_id:'task-1',status:wire}]}})) };
  expect(await createGetTaskStatus(environment).operation.perform(z as never,bundle as never)).toEqual({task_id:'task-1',status,is_ready:isReady});
  expect(z.request).toHaveBeenCalledTimes(1);
});
it('does not download results while a task is running', async () => {
  const z = { request:vi.fn(async () => ({status:200,data:{code:200,data:[{task_id:'task-1',status:'Running'}]}})) };
  await expect(createGetTaskResults(environment, vi.fn()).operation.perform(z as never,bundle as never)).rejects.toMatchObject({code:'TaskNotReady'});
  expect(z.request).toHaveBeenCalledTimes(1);
});
it('returns a deferred file pointer without downloading in file mode', async () => {
  const z = { request:vi.fn().mockResolvedValueOnce({status:200,data:{code:200,data:[{task_id:'task-1',status:'Ready'}]}})
    .mockResolvedValueOnce({status:200,data:{code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?api_key=secret&task_id=task-1&type=json'}}}),
    dehydrateFile:vi.fn((_fn: unknown, _input: unknown) => 'hydrate-pointer') };
  const result = await createGetTaskResults(environment, vi.fn()).operation.perform(z as never,{...bundle,inputData:{task_id:'task-1',output_mode:'file'}} as never);
  expect(result).toMatchObject({status:'ready',result_file:'hydrate-pointer',returned_count:0});
  expect(z.request).toHaveBeenCalledTimes(2);
  expect(z.dehydrateFile.mock.calls[0]?.[1]).toEqual({task_id:'task-1'});
});
it('reads a bounded preview and preserves a safe task ID', async () => {
  const z = { request:vi.fn().mockResolvedValueOnce({status:200,data:{code:200,data:[{task_id:'task-1',status:'Ready'}]}})
    .mockResolvedValueOnce({status:200,data:{code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?api_key=secret&task_id=task-1&type=json'}}})
    .mockResolvedValueOnce({status:200,body:Readable.from(['[{"name":"Example"}]']),getHeader:()=>null}),dehydrateFile:vi.fn(()=>'pointer') };
  expect(await createGetTaskResults(environment,vi.fn()).operation.perform(z as never,bundle as never)).toMatchObject({task_id:'task-1',status:'completed',record_count:1,records:[{name:'Example'}]});
});
