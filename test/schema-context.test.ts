import {readFileSync} from 'node:fs';
import {expect,it,vi} from 'vitest';
import {context} from '../src/creates/context.js';
import {environment} from '../thordata-zapier/src/environment.js';
const snapshots=()=>({serp:JSON.parse(readFileSync('thordata-zapier/schemas/serp.json','utf8')),web:JSON.parse(readFileSync('thordata-zapier/schemas/web-scraper.json','utf8'))});
it('reuses public schema cache across invocation-specific clients',async()=> {
  const data=snapshots();
  const first={request:vi.fn(async()=>({status:200,data:data.serp}))};
  const second={request:vi.fn()};
  await context(first as never,{authData:{}} as never,environment,data).schema.serp();
  expect((await context(second as never,{authData:{}} as never,environment,data).schema.serp()).engines).toHaveLength(34);
  expect(second.request).not.toHaveBeenCalled();
});
it('does not restore removed parameters in a later invocation on transient failure',async()=> {
  const data=snapshots();
  data.web.operations.data.resource='web_scraper_sdk';
  const first={request:vi.fn().mockResolvedValueOnce({status:200,data:data.web.operations}).mockResolvedValueOnce({status:404,data:{}})};
  const second={request:vi.fn(async()=>{throw Object.assign(new Error('reset'),{code:'ECONNRESET'});})};
  await expect(context(first as never,{authData:{}} as never,environment,data).schema.web('youtube_video-post_by-explore')).rejects.toThrow();
  await expect(context(second as never,{authData:{}} as never,environment,data).schema.web('youtube_video-post_by-explore')).rejects.toThrow();
});
it('shares concurrent public refreshes across invocation contexts',async()=> {
  const data=snapshots();
  const z={request:vi.fn(async()=>{await new Promise(resolve=>setTimeout(resolve,10));return {status:200,data:data.serp};})};
  await Promise.all([context(z as never,{authData:{}} as never,environment,data).schema.serp(),context(z as never,{authData:{}} as never,environment,data).schema.serp()]);
  expect(z.request).toHaveBeenCalledTimes(1);
});
