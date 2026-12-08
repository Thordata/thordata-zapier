import { expect,it,vi } from 'vitest';
import { Readable } from 'node:stream';
import { createClient } from '../src/http/request.js';
import { environment } from '../thordata-zapier/src/environment.js';
import { createTaskFile } from '../src/hydrators/task-file.js';

it.each([
  'https://example.com/download?task_id=task-1&type=json',
  'http://serp-dev-test.thordata.com/download?task_id=task-1&type=json',
  'https://scraperapi.thordata.com/download?task_id=another&type=json',
  'https://scraperapi.thordata.com/download?task_id=task-1&type=json&type=csv',
])('rejects untrusted file address %s',async(download)=> {
  const z = {request:vi.fn(async()=>({status:200,data:{code:200,data:{tasks_ids:'task-1',download}}}))};
  await expect(createClient(z as never,{web_data_api_token:'secret'},environment).downloadUrl('task-1')).rejects.toMatchObject({code:'InvalidResponse'});
  expect(z.request).toHaveBeenCalledTimes(1);
});
it('enforces the byte limit even without Content-Length',async()=> {
  const stream = Readable.from(['123','456']);
  const z = {request:vi.fn(async()=>({status:200,body:stream,getHeader:()=>null}))};
  await expect(createClient(z as never,{}, {...environment,maxDownloadBytes:4}).download(`${environment.scraperOrigin}/download`)).rejects.toMatchObject({code:'ResultTooLarge'});
  expect(stream.destroyed).toBe(true);
});
it('hydrates with fresh authentication and preserves Unicode file bytes',async()=> {
  const value = String.fromCodePoint(0x4e2d,0x6587);
  const bytes = Buffer.from(JSON.stringify([{title:value}]));
  const z = {request:vi.fn().mockResolvedValueOnce({status:200,data:{code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?task_id=task-1&type=json&api_key=secret'}}})
    .mockResolvedValueOnce({status:200,body:Readable.from([bytes]),getHeader:()=>null}),stashFile:vi.fn(async(_bytes: unknown, _length: unknown, _name: unknown, _type: unknown)=> 'https://files.example.com/file.json')};
  expect(await createTaskFile(environment)(z as never,{authData:{web_data_api_token:'secret'},inputData:{task_id:'task-1'}} as never)).toBe('https://files.example.com/file.json');
  expect(z.stashFile.mock.calls[0]?.[0]).toEqual(bytes);
});
it('does not export authentication fields supplied inside file records',async()=> {
  const bytes = Buffer.from('[{"name":"Example","api_key":"unexpected-key"}]');
  const z = {request:vi.fn().mockResolvedValueOnce({status:200,data:{code:200,data:{tasks_ids:'task-1',download:'https://scraperapi.thordata.com/download?task_id=task-1&type=json&api_key=secret'}}})
    .mockResolvedValueOnce({status:200,body:Readable.from([bytes]),getHeader:()=>null}),stashFile:vi.fn(async(_bytes: Buffer)=>'file')};
  await createTaskFile(environment)(z as never,{authData:{web_data_api_token:'secret'},inputData:{task_id:'task-1'}} as never);
  expect(z.stashFile.mock.calls[0][0].toString()).not.toContain('unexpected-key');
});
