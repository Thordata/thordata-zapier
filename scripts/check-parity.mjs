import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, packages, expectedActions, isMain, readJson, sharedSourceHash } from './build.mjs';

const shape = value => typeof value === 'function' ? '[function]' : Array.isArray(value) ? value.map(shape) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,shape(value[key])])) : value;
export function compareApps(production, test) {
  for (const app of [production,test]) {
    assert.deepEqual(Object.keys(app.creates).sort(),expectedActions,'Exactly four actions are required.');
    assert.ok(!Object.values(app.triggers ?? {}).some(trigger=>!trigger.display?.hidden),'Visible triggers are not supported.');
    assert.equal(Object.keys(app.searches ?? {}).length,0,'Search operations are not supported.');
  }
  assert.deepEqual(shape(production),shape(test),'App definitions differ outside environment closures.');
}
export async function compareDynamicFields(production,test,action,selector,values) {
  const offline = {request:async()=>{throw Object.assign(new Error('Offline parity check.'),{code:'ECONNRESET'});}};
  for (const value of values) {
    const bundle = {authData:{},inputData:{[selector]:value},meta:{}};
    const fields = await Promise.all([production,test].map(async app => {
      const groups = await Promise.all(app.creates[action].operation.inputFields.filter(field=>typeof field === 'function').map(field=>field(offline,bundle)));
      // Environment snapshots can vary in defaults, choices, and presentation; required wire fields must match.
      return groups.flat().map(({key,type,required})=>({key,type,required:Boolean(required)})).sort((a,b)=>a.key.localeCompare(b.key));
    }));
    assert.deepEqual(fields[0],fields[1],`Dynamic fields differ for ${action}/${value}.`);
  }
}
export async function checkParity() {
  const apps = await Promise.all(Object.values(packages).map(async name=>(await import(pathToFileURL(resolve(root,name,'dist/index.js')).href)).default));
  compareApps(...apps);
  const source = await sharedSourceHash();
  const manifests = [];
  for (const [environment,name] of Object.entries(packages)) {
    const metadata = await readJson(resolve(root,name,'build/metadata.json'));
    assert.equal(metadata.sharedSourceSha256,source,'Rebuild after shared source changes.');
    assert.equal(metadata.environment,environment);
    const web = await readJson(resolve(root,name,'schemas/web-scraper.json'));
    const serp = await readJson(resolve(root,name,'schemas/serp.json'));
    manifests.push(await readJson(resolve(root,name,'schemas/provenance.json')));
    assert.ok(Array.isArray(web.operations?.data?.operations),'An environment-specific operation catalog is required.');
    assert.deepEqual(web.operations.data.operations.map(operation=>operation.spider_id),manifests.at(-1).operationIds,'Catalog order must match recorded provenance.');
    assert.deepEqual(Object.keys(web.parameters).sort(),[...manifests.at(-1).operationIds].sort(),'Every supported operation requires a parameter snapshot.');
    assert.ok(Array.isArray(serp.data?.categories) && serp.data.categories.some(category=>category.engines?.length > 0),'An environment-specific SERP schema is required.');
  }
  // Backend catalogs are environment-specific and may intentionally differ during rollout.
  // Definition and source parity remain mandatory; parameter contracts are checked offline.
  const commonOperations=manifests[0].operationIds.filter(id=>manifests[1].operationIds.includes(id));
  const snapshots=await Promise.all(Object.values(packages).map(name=>readJson(resolve(root,name,'schemas/web-scraper.json'))));
  for(const id of commonOperations){
    const shape=payload=>payload.parameters[id].data.parameters.map(({key,type,required})=>({key,type,required})).sort((a,b)=>a.key.localeCompare(b.key));
    assert.deepEqual(shape(snapshots[0]),shape(snapshots[1]),`Parameter contracts differ for ${id}.`);
  }
  const commonEngines = manifests[0].engineIds.filter(id=>manifests[1].engineIds.includes(id));
  await compareDynamicFields(...apps,'run_search','engine',commonEngines);
  console.log('Parity passed: authentication, four action schemas, output contracts, and shared source hashes match.');
}
if (isMain(import.meta.url)) await checkParity();
