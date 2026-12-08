import {describe,expect,it,vi} from 'vitest';
import {normalizeWebOperations,normalizeWebSchema} from '../src/schema/web-scraper.js';
import {createSchemaRepository,createSchemaState} from '../src/schema/repository.js';
import {buildWebParameters} from '../src/web-scraper/parameters.js';
import {createStartDataTask} from '../src/creates/start-data-task.js';
import {environment} from '../thordata-zapier-testenv/src/environment.js';

const entry=(id:string,host='example.com')=>({value:id,spider_id:id,spider_name:host,name:'Configured Operation',product_type:'text',execution_path:'/builder'});
const catalog=(entries:unknown[],resource='web_scraper_sdk')=>({code:0,data:{schema_version:'1',resource,operations:entries}});
const parameterSchema=(id:string)=>({code:0,data:{schema_version:'1',resource:'web_scraper',...entry(id),parameters:[{key:'query',label:'Query',type:'string',control:'input',required:true,options:[],operators:[]},{key:'limit',label:'Limit',type:'number',control:'number',required:false,default_value:2,options:[],operators:[]}],general_parameters:[],validation_rules:[],warnings:[]}});
const snapshots={serp:{},web:{operations:catalog([entry('legacy')],'web_scraper'),parameters:{legacy:parameterSchema('legacy')}}};
describe('backend-configured SDK catalog',()=>{
  it('accepts new IDs and preserves backend ordering',()=>{
    expect(normalizeWebOperations(catalog([entry('new_second'),entry('new_first')])).map(x=>x.id)).toEqual(['new_second','new_first']);
  });
  it('keeps English distinct labels and excludes unsupported media execution',()=>{
    const rows=[entry('a'),{...entry('b','other.com'),name:String.fromCodePoint(0x4e2d,0x6587)},{...entry('video'),product_type:'video',execution_path:'/video_builder'}];
    const operations=normalizeWebOperations(catalog(rows));
    expect(operations).toHaveLength(2);
    expect(operations[0].name).not.toBe(operations[1].name);
    expect(JSON.stringify(operations)).not.toMatch(/\p{Script=Han}/u);
  });
  it.each([
    [entry('duplicate'),entry('duplicate')],
    [{...entry('a'),value:'different'}],
    [{...entry('a'),spider_name:'https://evil.example/path'}],
    [{...entry('a'),execution_path:'/untrusted'}],
  ])('rejects incompatible metadata',(...rows)=>expect(()=>normalizeWebOperations(catalog(rows))).toThrow());
  it('normalizes new operation parameters without a field allowlist',()=>{
    const schema=normalizeWebSchema(parameterSchema('new_id'),'new_id');
    expect(buildWebParameters(schema,{query:'value'})).toEqual({query:'value',limit:2});
  });
  it('submits a newly configured ID using catalog host and schema fields',async()=>{
    const z={request:vi.fn().mockResolvedValueOnce({status:200,data:catalog([entry('brand_new')])}).mockResolvedValueOnce({status:200,data:parameterSchema('brand_new')}).mockResolvedValueOnce({status:200,data:{code:200,data:{task_id:'new-task'}}})};
    const result=await createStartDataTask(environment,snapshots).operation.perform(z as never,{authData:{web_data_api_token:'secret'},inputData:{operation:'brand_new',query:'example'}} as never);
    expect(result.task_id).toBe('new-task');
    const request=z.request.mock.calls[2][0];
    expect(request.url).toBe('http://serp-dev-test.thordata.com/builder');
    const body=new URLSearchParams(request.body);
    expect(body.get('spider_name')).toBe('example.com');
    expect(body.get('spider_id')).toBe('brand_new');
    expect(JSON.parse(body.get('spider_parameters')!)).toEqual([{query:'example',limit:2}]);
  });
  it('does not submit removed products even if their snapshot exists',async()=>{
    const z={request:vi.fn(async()=>({status:200,data:catalog([])}))};
    await expect(createStartDataTask(environment,snapshots).operation.perform(z as never,{authData:{web_data_api_token:'secret'},inputData:{operation:'legacy',query:'example'}} as never)).rejects.toMatchObject({code:'OperationUnavailable'});
    expect(z.request).toHaveBeenCalledTimes(1);
  });
  it('keeps task parameters named like action controls separate',async()=>{
    const schema=parameterSchema('new_id');schema.data.parameters=[{key:'operation',label:'Operation Data',type:'string',control:'input',required:true,options:[],operators:[]}];
    const z={request:vi.fn().mockResolvedValueOnce({status:200,data:catalog([entry('new_id')])}).mockResolvedValueOnce({status:200,data:schema}).mockResolvedValueOnce({status:200,data:{code:200,data:{task_id:'task'}}})};
    await createStartDataTask(environment,snapshots).operation.perform(z as never,{authData:{web_data_api_token:'secret'},inputData:{operation:'new_id',web_input__6f7065726174696f6e:'task-data'}} as never);
    const body=new URLSearchParams(z.request.mock.calls[2][0].body);
    expect(JSON.parse(body.get('spider_parameters')!)).toEqual([{operation:'task-data'}]);
  });
  it('uses declared numeric wire types instead of legacy parameter names',()=>{
    const schema=normalizeWebSchema(parameterSchema('new'),'new');
    schema.fields=[{key:'num_of_posts',label:'Number of Posts',type:'number',required:true,visible:true}];
    expect(buildWebParameters(schema,{num_of_posts:2})).toEqual({num_of_posts:2});
  });
  it('refreshes membership for every request and stops removed tasks',async()=>{
    let removed=false;
    const fetcher=vi.fn(async(url:string)=>url.endsWith('/sdk/operations')?catalog(removed?[]:[entry('new_id')]):parameterSchema('new_id'));
    const repo=createSchemaRepository('test',snapshots,fetcher,'http://api-dev-test.thordata.com');
    expect((await repo.web('new_id')).id).toBe('new_id');
    removed=true;
    expect(await repo.operations()).toEqual([]);
    await expect(repo.web('new_id')).rejects.toMatchObject({code:'OperationUnavailable'});
  });
  it('fails closed on catalog outages after a successful SDK response',async()=>{
    let failed=false;
    const fetcher=vi.fn(async()=>{if(failed)throw {status:503};return catalog([]);});
    const state=createSchemaState();
    await createSchemaRepository('production',snapshots,fetcher,'https://api.thordata.com',state).operations();
    failed=true;
    await expect(createSchemaRepository('production',snapshots,fetcher,'https://api.thordata.com',state).operations()).rejects.toThrow();
  });
  it('uses only production legacy snapshot on SDK 404 before rollout',async()=>{
    const fetcher=vi.fn(async()=>{throw {status:404};});
    const repo=createSchemaRepository('production',snapshots,fetcher,'https://api.thordata.com');
    expect((await repo.operations()).map(x=>x.id)).toEqual(['legacy']);
    expect(fetcher).toHaveBeenCalledExactlyOnceWith('https://api.thordata.com/web-scraper/sdk/operations');
    await expect(createSchemaRepository('test',snapshots,fetcher,'http://api-dev-test.thordata.com').operations()).rejects.toThrow();
  });
  it('never falls back to legacy after SDK success or with an SDK snapshot',async()=>{
    const state=createSchemaState();
    await createSchemaRepository('production',snapshots,async()=>catalog([]),'https://api.thordata.com',state).operations();
    await expect(createSchemaRepository('production',snapshots,async()=>{throw{status:404};},'https://api.thordata.com',state).operations()).rejects.toThrow();
    const sdk={...snapshots,web:{...snapshots.web,operations:catalog([])}};
    await expect(createSchemaRepository('production',sdk,async()=>{throw{status:404};},'https://api.thordata.com').operations()).rejects.toThrow();
  });
  it('does not cache an old parameter response after catalog metadata changes',async()=>{
    let host='example.com';
    let release!:(value:unknown)=>void;
    let signal!:()=>void;
    const started=new Promise<void>(resolve=>{signal=resolve;});
    let calls=0;
    const repo=createSchemaRepository('test',snapshots,async(url)=>{
      if(url.endsWith('/sdk/operations'))return catalog([entry('new_id',host)]);
      if(calls++===0){signal();return new Promise(resolve=>{release=resolve;});}
      const response=parameterSchema('new_id');response.data.spider_name=host;return response;
    },'http://api-dev-test.thordata.com');
    const pending=repo.web('new_id').catch(error=>error);
    await started;host='changed.example.com';await repo.operations();
    release(parameterSchema('new_id'));
    expect(await pending).toMatchObject({code:'OperationUnavailable'});
    expect((await repo.web('new_id')).host).toBe(host);
    expect(calls).toBe(2);
  });
});
