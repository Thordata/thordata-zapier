import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { root, packages, docs, isMain } from './build.mjs';
import { inspectArchiveEntries } from './check-artifacts.mjs';

export async function checkDocs() {
  for (const [environment,name] of Object.entries(packages)) {
    const directory = resolve(root,name);
    const files = await Promise.all(docs.map(async name=>({name,text:await readFile(resolve(directory,name),'utf8')})));
    inspectArchiveEntries(files,environment);
    for (const file of files) assert.ok(file.text.trim().length > 50,`Missing package documentation: ${name}/${file.name}`);
    const readme = files[0].text;
    const app = (await import(pathToFileURL(resolve(directory,'dist/index.js')).href)).default;
    for (const action of Object.values(app.creates)) {
      assert.ok(readme.includes(action.display.label),`Undocumented action ${action.key}`);
      const fields = new Set(action.operation.outputFields.map(field=>field.key));
      for (const key of Object.keys(action.operation.sample ?? {})) {
        // Task records have provider-specific keys; records_json is the stable mapped field.
        if (action.key === 'get_task_results' && key === 'records' && Array.isArray(action.operation.sample.records)) continue;
        assert.ok(fields.has(key),`Sample field ${action.key}.${key} is missing from the output contract.`);
      }
    }
    for (const field of app.authentication.fields) assert.ok(readme.includes(field.label),`Undocumented authentication field ${field.key}`);
    const outputKeys = new Set(Object.values(app.creates).flatMap(action=>action.operation.outputFields.map(field=>field.key)));
    for (const key of ['returned_count','record_count','error_record_count','preview_status']) {
      assert.ok(outputKeys.has(key),`Documented output field does not exist: ${key}`);
      assert.ok(readme.includes(key),`Output field is undocumented: ${key}`);
    }
    for (const text of ['25-second','1 MiB','10 MiB','same ID','TaskNotReady','SubmissionUnknown','charge']) assert.ok(readme.includes(text),`Missing lifecycle/limit documentation: ${text}`);
    if (environment === 'test') assert.ok(/test environment/i.test(readme) && /private/i.test(readme),'The test package must identify its private environment.');
  }
  console.log('Documentation checks passed against both built app definitions.');
}
if (isMain(import.meta.url)) await checkDocs();
