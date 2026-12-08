import { expect, it, vi } from 'vitest';
import { createClient } from '../src/http/request.js';
import { environment } from '../thordata-zapier/src/environment.js';

function mockZ(response: unknown) { return { request: vi.fn(async (_options: unknown) => response) }; }
it('recognizes authentication failures inside HTTP success without exposing details', async () => {
  const z = mockZ({ status: 200, data: { code: 401, msg: 'secret-value' } });
  await expect(createClient(z as never, { serp_api_key: 'secret-value' }, environment).serp({ q: 'hello' })).rejects.toMatchObject({ code: 'AuthenticationFailed' });
});
it.each(['Package has expired!','Package has expired !'])('identifies an expired plan from the known upstream message: %s',async(message)=>{
  const z=mockZ({status:200,data:{code:400,data:message}});
  await expect(createClient(z as never,{serp_api_key:'secret'},environment).serp({q:'example'})).rejects.toMatchObject({code:'SubscriptionExpired'});
});
it('distinguishes an exhausted usage limit from malformed response data',async()=>{
  const z=mockZ({status:200,data:{code:400,data:'Your API key has reached its usage limit and is no longer valid.'}});
  await expect(createClient(z as never,{serp_api_key:'secret'},environment).serp({q:'example'})).rejects.toMatchObject({code:'UsageLimitExceeded'});
});
it('submits a task once when the transport outcome is uncertain', async () => {
  const z = { request: vi.fn(async () => { throw new Error('network reset key=secret-value'); }) };
  await expect(createClient(z as never, { web_data_api_token: 'secret-value' }, environment).submit({})).rejects.toMatchObject({ code: 'SubmissionUnknown' });
  expect(z.request).toHaveBeenCalledTimes(1);
});
it('does not retry or follow redirects on mutation requests', async () => {
  const z = mockZ({ status: 302, data: {} });
  await expect(createClient(z as never, { web_data_api_token: 'secret' }, environment).submit({})).rejects.toThrow();
  expect(z.request.mock.calls[0]?.[0]).toMatchObject({ redirect: 'manual', throwForThrottlingEarly: false });
});
it('keeps anonymous schema calls free of authentication headers', async () => {
  const z = mockZ({ status: 200, data: { code: 0, data: {} } });
  await createClient(z as never, { serp_api_key: 'secret-value' }, environment).publicJson(`${environment.apiOrigin}/serp/playground/schema?lang=en`);
  expect(z.request.mock.calls[0]?.[0]).toMatchObject({ headers: { Accept: 'application/json' } });
  expect(JSON.stringify(z.request.mock.calls)).not.toContain('secret-value');
});
it('rejects cross-environment schema URLs before making a request', async () => {
  const z = mockZ({ status: 200, data: {} });
  await expect(createClient(z as never, {}, environment).publicJson('http://api-dev-test.thordata.com/web-scraper/schema/operations')).rejects.toThrow();
  expect(z.request).not.toHaveBeenCalled();
});
it('enforces one deadline across calls', async () => {
  const z = mockZ({ status: 200, data: { code: 200, data: [] } });
  let now = 0;
  const client = createClient(z as never, { web_data_api_token: 'secret' }, environment, () => now);
  now = 25001;
  await expect(client.status('task-1')).rejects.toMatchObject({ code: 'RequestTimeout' });
  expect(z.request).not.toHaveBeenCalled();
});
it('does not turn a paid search throttle into an automatic replay',async()=> {
  const throttle = vi.fn();
  const z = {request:vi.fn(async()=>({status:429,data:{}})),errors:{ThrottledError:throttle}};
  await expect(createClient(z as never,{serp_api_key:'secret'},environment).serp({q:'example'})).rejects.toMatchObject({code:'RateLimited'});
  expect(throttle).not.toHaveBeenCalled();
});
it('aborts a request at the absolute invocation deadline',async()=> {
  const z = {request:vi.fn((_options: {signal: AbortSignal})=>new Promise((_resolve,reject)=>{
    _options.signal?.addEventListener('abort',()=>reject(new Error('aborted')));
  }))};
  const started = Date.now();
  await expect(createClient(z as never,{serp_api_key:'secret'},{...environment,operationBudgetMs:30}).serp({q:'example'})).rejects.toMatchObject({code:'RequestTimeout'});
  expect(Date.now()-started).toBeLessThan(500);
});
it('retains an accepted task ID even if the budget expires after acceptance',async()=> {
  let now=0;
  const z = {request:vi.fn(async()=>{now=25001;return {status:200,data:{code:200,data:{task_id:'accepted'}}};})};
  expect(await createClient(z as never,{web_data_api_token:'secret'},environment,()=>now).submit({})).toMatchObject({data:{task_id:'accepted'}});
});
it('rejects padded credentials before a sign header can escape log scrubbing',async()=> {
  const z = mockZ({status:200,data:{code:200,data:[]}});
  await expect(createClient(z as never,{web_data_api_token:' secret '},environment).status('task-1')).rejects.toMatchObject({code:'InvalidParameters'});
  expect(z.request).not.toHaveBeenCalled();
});
