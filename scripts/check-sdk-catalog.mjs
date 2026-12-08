import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createAppTester} from 'zapier-platform-core';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const environment=process.argv[2];
if(!['test','production'].includes(environment))throw new Error('Select test or production explicitly.');
const name=environment==='test'?'thordata-zapier-testenv':'thordata-zapier';
const api=environment==='test'?'http://api-dev-test.thordata.com':'https://api.thordata.com';
const report={environment,at:new Date().toISOString(),status:'not_run'};
try{
  const response=await fetch(`${api}/web-scraper/sdk/operations`,{signal:AbortSignal.timeout(15000),redirect:'error'});
  report.http_status=response.status;
  const raw=response.ok?await response.json():null;
  const app=(await import(pathToFileURL(resolve(root,name,'dist/index.js')).href)).default;
  const tester=createAppTester(app);
  const operation=app.creates.start_data_task.operation;
  const choices=operation.inputFields.find(field=>field.key==='operation').choices.perform;
  const actual=await tester(choices,{authData:{},inputData:{}});
  const ids=actual.results.map(value=>value.id);
  if(response.ok){
    const expected=raw.data.operations.filter(row=>row.product_type==='text'&&row.execution_path==='/builder').map(row=>row.spider_id);
    if(JSON.stringify(ids)!==JSON.stringify(expected))throw new Error('Runtime choices differ from the configured catalog.');
    report.catalog_source='live_sdk';
  }else{
    if(environment!=='production'||response.status!==404)throw new Error('The catalog endpoint is unavailable.');
    const snapshot=JSON.parse(await readFile(resolve(root,name,'schemas/web-scraper.json'),'utf8'));
    if(snapshot.operations.data.resource!=='web_scraper')throw new Error('Legacy fallback is not permitted.');
    if(JSON.stringify(ids)!==JSON.stringify(snapshot.operations.data.operations.map(row=>row.spider_id)))throw new Error('Legacy fallback differs from the production snapshot.');
    report.catalog_source='production_legacy_snapshot';
  }
  const fields=operation.inputFields.find(field=>typeof field==='function');
  const cases=[];
  for(const id of ids){
    const values=await tester(fields,{authData:{},inputData:{operation:id}});
    if(values.some(field=>/\p{Script=Han}/u.test(field.label??'')))throw new Error('Non-English UI label.');
    cases.push({id,fields:values.map(({key,type,required})=>({key,type,required}))});
  }
  report.operation_ids=ids;report.cases=cases;report.status='passed';
}catch(error){report.status='failed';report.error='The live catalog or runtime field checks did not complete.';process.exitCode=1;}
await mkdir(resolve(root,'evidence',environment),{recursive:true});
await writeFile(resolve(root,'evidence',environment,'sdk-catalog.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report));
