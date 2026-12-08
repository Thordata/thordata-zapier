import { expect, it, vi } from 'vitest';
import { createAuthentication } from '../src/authentication.js';
import { environment } from '../thordata-zapier/src/environment.js';

it('rejects empty credentials before contacting a service', async () => {
  const z = { request: vi.fn() };
  const auth = createAuthentication(environment);
  await expect(auth.test(z as never, { authData: { connection_name: 'Work' } } as never)).rejects.toMatchObject({ code: 'MissingCredential' });
  expect(z.request).not.toHaveBeenCalled();
});
it('accepts empty read-only history and returns only safe connection fields', async () => {
  const z = { request: vi.fn(async () => ({ status: 200, data: { code: 0, data: { list: [], count: 0 } } })) };
  const result = await createAuthentication(environment).test(z as never, { authData: { connection_name: 'Work', serp_api_key: 'secret' } } as never);
  expect(result).toEqual({ connection_name: 'Work', serp_verified: true, web_verified: false });
  expect(z.request.mock.calls).toHaveLength(1);
});
it('fails when the second supplied credential is invalid', async () => {
  const z = { request: vi.fn().mockResolvedValueOnce({ status: 200, data: { code: 0, data: { list: [] } } }).mockResolvedValueOnce({ status: 200, data: { code: 10047 } }) };
  await expect(createAuthentication(environment).test(z as never, { authData: { connection_name: 'Work', serp_api_key: 'first', web_data_api_token: 'second' } } as never)).rejects.toMatchObject({ code: 'AuthenticationFailed' });
});
it('rejects labels containing either credential', async () => {
  await expect(createAuthentication(environment).test({ request: vi.fn() } as never, { authData: { connection_name: 'my-secret', serp_api_key: 'my-secret' } } as never)).rejects.toMatchObject({ code: 'InvalidParameters' });
});
it('rejects a label containing the trimmed credential',async()=> {
  const z = {request:vi.fn(async()=>({status:200,data:{code:0,data:{list:[]}}}))};
  await expect(createAuthentication(environment).test(z as never,{authData:{connection_name:'secret-value',serp_api_key:' secret-value '}} as never)).rejects.toMatchObject({code:'InvalidParameters'});
  expect(z.request).not.toHaveBeenCalled();
});
