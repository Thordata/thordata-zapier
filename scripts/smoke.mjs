import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createAppTester } from 'zapier-platform-core';
import dotenv from 'dotenv';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [environment, ...args] = process.argv.slice(2);
if (!['test','production'].includes(environment)) throw new Error('Select test or production explicitly.');
const name = environment === 'test' ? 'thordata-zapier-testenv' : 'thordata-zapier';
const valueFlags = new Set(['--action','--input','--task-id','--query']);
const flag = key => {
  const inline = args.find(argument => argument.startsWith(`${key}=`));
  if (inline) return inline.slice(key.length + 1);
  const index = args.indexOf(key);
  return index < 0 ? undefined : args[index + 1];
};
// `npm run` can consume a leading `--flag` and forward only its value, so a
// bare positional token is accepted as the action when no flag survives.
const positionals = [];
for (let index = 0; index < args.length; index += 1) {
  if (valueFlags.has(args[index])) { index += 1; continue; }
  if (args[index].startsWith('--')) continue;
  positionals.push(args[index]);
}
const action = flag('--action') ?? positionals[0] ?? 'auth';
if (!['auth','schema','run_search','start_data_task','get_task_status','get_task_results'].includes(action)) throw new Error('Unsupported smoke action.');
if (['run_search','start_data_task'].includes(action) && !args.includes('--allow-billable')) throw new Error('This action can consume credits. Supply --allow-billable explicitly.');
dotenv.config({path:resolve(root,name,'.env'),quiet:true});
const prefix = `THORDATA_${environment.toUpperCase()}_`;
const authData = {
  serp_api_key:process.env[`${prefix}SERP_API_KEY`] ?? '',
  web_data_api_token:process.env[`${prefix}WEB_DATA_API_TOKEN`] ?? '',
  connection_name:process.env[`${prefix}CONNECTION_NAME`] ?? `${environment} smoke`,
};
const report = {environment,action,at:new Date().toISOString(),status:'not_run',duration_ms:0};
const started = Date.now();
try {
  if (action === 'schema') {
    const api = environment === 'test' ? 'http://api-dev-test.thordata.com' : 'https://api.thordata.com';
    for (const path of ['/serp/playground/schema?lang=en','/web-scraper/sdk/operations']) {
      const response = await fetch(`${api}${path}`,{redirect:'error',signal:AbortSignal.timeout(10000)});
      if (!response.ok) throw new Error('Public schema request failed.');
      const body = await response.json();
      if (body.code !== 0 || !body.data) throw new Error('Public schema response was incompatible.');
    }
  } else {
    if (!authData.serp_api_key && !authData.web_data_api_token) throw new Error('Missing environment-specific credentials.');
    const app = (await import(pathToFileURL(resolve(root,name,'dist/index.js')).href)).default;
    const tester = createAppTester(app);
    const inputPath = flag('--input');
    const inputData = inputPath ? JSON.parse(await readFile(resolve(inputPath),'utf8')) : {};
    const result = await tester(action === 'auth' ? app.authentication.test : app.creates[action].operation.perform,{authData,inputData});
    if (typeof result?.task_id === 'string' && /^[\w-]{1,200}$/u.test(result.task_id) && !Object.values(authData).some(secret=>secret && result.task_id.includes(secret))) report.task_id = result.task_id;
  }
  report.status = 'passed';
} catch(error) {
  report.status = 'blocked_or_failed';
  report.reason = !authData.serp_api_key && !authData.web_data_api_token && action !== 'schema' ? 'Missing environment-specific credentials.' : 'The requested smoke check did not complete. Inspect the service and connection using sanitized logs.';
  process.exitCode = 1;
} finally {
  report.duration_ms = Date.now() - started;
  const directory = resolve(root,'evidence',environment);
  await mkdir(directory,{recursive:true});
  await writeFile(resolve(directory,`${action}.json`),`${JSON.stringify(report,null,2)}\n`);
  process.stdout.write(`${JSON.stringify(report)}\n`);
}
