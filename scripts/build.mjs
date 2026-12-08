import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve, relative, delimiter } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';

export const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const packages = { production:'thordata-zapier', test:'thordata-zapier-testenv' };
export const docs = ['README.md','PRIVACY.md','CHANGELOG.md','LICENSE'];
export const expectedActions = ['get_task_results','get_task_status','run_search','start_data_task'];
export const sha256 = value => createHash('sha256').update(value).digest('hex');
export const readJson = async path => JSON.parse(await readFile(path,'utf8'));
export const isMain = url => process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === url;
export const nodeEnv = () => ({...process.env, PATH:`${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ''}`,NO_UPDATE_NOTIFIER:'1',CI:'true'});
export function run(args, cwd = root, options = {}) {
  const result = spawnSync(process.execPath,args,{cwd,env:nodeEnv(),encoding:'utf8',timeout:300000,maxBuffer:16*1024*1024,...options});
  if (result.stdout) process.stdout.write(result.stdout);
  if (result.stderr) process.stderr.write(result.stderr);
  if (result.error || result.status !== 0) {
    const error = new Error(`Command failed (${result.status}): ${args[0]} ${args.slice(1).join(' ')}\n${result.error?.message ?? ''}`);
    error.result = {status:result.status,stdout:result.stdout,stderr:result.stderr};
    throw error;
  }
  return {status:result.status,stdout:result.stdout,stderr:result.stderr};
}
export async function walk(directory) {
  const output = [];
  for (const entry of await readdir(directory,{withFileTypes:true})) {
    const path = resolve(directory,entry.name);
    if (entry.isSymbolicLink()) throw new Error(`Symlink is not allowed: ${path}`);
    if (entry.isDirectory()) output.push(...await walk(path));
    else output.push(path);
  }
  return output.sort();
}
export async function sharedSourceHash() {
  const files = await walk(resolve(root,'src'));
  return sha256(Buffer.concat(await Promise.all(files.map(async file => Buffer.concat([Buffer.from(relative(root,file).replaceAll('\\','/')+'\0'),await readFile(file)])))));
}
export async function buildPackage(environment) {
  const name = packages[environment];
  if (!name) throw new Error('Specify exactly production or test.');
  if (process.versions.node.split('.')[0] !== '22') throw new Error('Build with the pinned Node.js 22 runtime.');
  const directory = resolve(root,name);
  const result = await build({entryPoints:[resolve(directory,'src/index.ts')],outfile:resolve(directory,'dist/index.js'),bundle:true,
    platform:'node',target:'node22',format:'esm',packages:'external',external:['zapier-platform-core'],keepNames:true,minify:false,sourcemap:false,
    metafile:true,absWorkingDir:root,logLevel:'info'});
  const inputs = Object.keys(result.metafile.inputs);
  const other = packages[environment === 'test' ? 'production':'test'];
  if (inputs.some(input=>input.replaceAll('\\','/').includes(other+'/'))) throw new Error('Build included the opposite environment.');
  await mkdir(resolve(directory,'build'),{recursive:true});
  await writeFile(resolve(directory,'build/metadata.json'),JSON.stringify({environment,name,sharedSourceSha256:await sharedSourceHash(),bundleSha256:sha256(await readFile(resolve(directory,'dist/index.js'))),inputs:inputs.sort()},null,2)+'\n');
}
if (isMain(import.meta.url)) await buildPackage(process.argv[2]);
