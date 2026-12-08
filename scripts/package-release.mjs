import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { access, copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { resolve, dirname, delimiter, basename } from 'node:path';
import { root, packages, docs, isMain, readJson, run, sha256, buildPackage } from './build.mjs';
import { checkArtifacts, inspectArchiveEntries, inspectBundle, releaseFiles } from './check-artifacts.mjs';
import { checkLanguage } from './check-language.mjs';
import { checkParity } from './check-parity.mjs';
import { checkDocs } from './check-docs.mjs';
import { cliCheck } from './verify.mjs';

const require = createRequire(import.meta.url);
const Zip = require('adm-zip');

export function standaloneLock(lock, manifest) {
  assert.equal(lock.lockfileVersion,3,'A version 3 authoritative lockfile is required.');
  const selected = new Map();
  const find = (from, name) => {
    let current = from;
    while (true) {
      const candidate = `${current ? current+'/':''}node_modules/${name}`;
      if (lock.packages[candidate]) return candidate;
      if (!current) return undefined;
      const index = current.lastIndexOf('/node_modules/');
      current = index < 0 ? '' : current.slice(0,index);
    }
  };
  const visit = (from, name, optional = false) => {
    const key = find(from,name);
    if (!key && optional) return;
    assert.ok(key,`Missing locked runtime dependency: ${name}`);
    if (selected.has(key)) return;
    const entry = structuredClone(lock.packages[key]);
    assert.ok(!entry.link && entry.version && entry.resolved?.startsWith('https://') && entry.integrity,`Non-portable runtime dependency: ${key}`);
    delete entry.dev; delete entry.devOptional;
    selected.set(key,entry);
    for (const dependency of Object.keys({...entry.dependencies,...entry.optionalDependencies,...entry.peerDependencies})) {
      visit(key,dependency,Boolean(entry.optionalDependencies?.[dependency] || entry.peerDependenciesMeta?.[dependency]?.optional));
    }
  };
  for (const [name,version] of Object.entries(manifest.dependencies)) {
    assert.match(version,/^\d+\.\d+\.\d+$/,'Runtime dependencies must use exact versions.');
    visit('',name);
    assert.equal(selected.get(find('',name)).version,version);
  }
  return {name:manifest.name,version:manifest.version,lockfileVersion:3,requires:true,packages:{'':{name:manifest.name,version:manifest.version,license:manifest.license,dependencies:manifest.dependencies,engines:manifest.engines},...Object.fromEntries([...selected].sort(([a],[b])=>a.localeCompare(b)))}};
}

async function npmCli() {
  const candidates = [process.env.npm_execpath,...(process.env.PATH ?? '').split(delimiter).map(directory=>resolve(directory,'node_modules/npm/bin/npm-cli.js'))].filter(Boolean);
  for (const candidate of candidates) { try { await access(candidate); return candidate; } catch {} }
  throw new Error('Run package:release with npm so the exact npm CLI path is available.');
}

export function standaloneImport(directory) {
  // Resolution hooks ensure missing files cannot be borrowed from the parent checkout.
  const source = `import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';
const directory = resolve(process.argv[1]);
registerHooks({resolve(specifier,context,nextResolve) {
  const result = nextResolve(specifier,context);
  if (result.url.startsWith('file:')) {
    const path = fileURLToPath(result.url);
    assert.ok(path.startsWith(directory + sep),'Dependency escapes standalone package: '+path);
  }
  return result;
}});
const app = (await import(pathToFileURL(resolve(directory,'dist/index.js')).href)).default;
const manifest = JSON.parse(readFileSync(resolve(directory,'package.json'),'utf8'));
assert.equal((await import(manifest.name)).default,app,'Package self reference resolves to another app.');
assert.deepEqual(Object.keys(app.creates).sort(),['get_task_results','get_task_status','run_search','start_data_task']);
assert.equal(app.platformVersion,'19.3.0');
assert.equal(typeof app.hydrators.taskFile,'function');
console.log('Standalone module resolution and four-action import passed.');`;
  return run(['--input-type=module','-e',source,directory],directory);
}

async function inspectZip(path, environment, kind) {
  const zip = new Zip(path);
  const entries = zip.getEntries().filter(entry=>!entry.isDirectory);
  inspectArchiveEntries(entries.map(entry=>({name:entry.entryName,text:entry.entryName.startsWith('node_modules/') ? '' : entry.getData().toString('utf8')})),environment,kind);
  assert.ok(entries.some(entry=>entry.entryName === 'dist/index.js'),`${basename(path)} is missing the application bundle.`);
  inspectBundle(zip.readAsText('dist/index.js'),environment);
  return entries.map(entry=>entry.entryName).sort();
}

export async function packageRelease({remote = true} = {}) {
  for (const environment of Object.keys(packages)) await buildPackage(environment);
  await checkLanguage(); await checkParity(); await checkArtifacts(); await checkDocs();
  const lock = await readJson(resolve(root,'package-lock.json'));
  const npm = await npmCli();
  await mkdir(resolve(root,'artifacts'),{recursive:true});
  const destination = await mkdtemp(resolve(root,'artifacts/release-'));
  const report = {createdAt:new Date().toISOString(),node:process.versions.node,cli:'19.3.0',authoritativeLockSha256:sha256(await readFile(resolve(root,'package-lock.json'))),packages:[],deployment:'not-run',liveCredentials:'not-tested'};
  try {
    for (const [environment,name] of Object.entries(packages)) {
      const original = resolve(root,name);
      const directory = resolve(destination,'stages',name);
      await mkdir(resolve(directory,'dist'),{recursive:true});
      for (const file of ['package.json','dist/index.js',...docs]) await copyFile(resolve(original,file),resolve(directory,file));
      const manifest = await readJson(resolve(directory,'package.json'));
      const projected = standaloneLock(lock,manifest);
      const lockText = JSON.stringify(projected,null,2)+'\n';
      await writeFile(resolve(directory,'package-lock.json'),lockText);
      // CLI 19.3 reads .gitignore for source archives; .zapierignore remains an explicit package policy.
      await copyFile(resolve(original,'.zapierignore'),resolve(directory,'.zapierignore'));
      await writeFile(resolve(directory,'.gitignore'),'node_modules/\nbuild/\n.zapierignore\n.gitignore\n.env*\n.zapierapprc\n');
      const current = {environment,name,version:manifest.version,lockSha256:sha256(lockText),runtimeDependencyCount:Object.keys(projected.packages).length-1};
      report.packages.push(current);
      current.install = run([npm,'ci','--omit=dev','--ignore-scripts','--no-audit','--no-fund','--workspaces=false','--prefix',directory],directory);
      assert.equal(await readFile(resolve(directory,'package-lock.json'),'utf8'),lockText,'npm ci changed the projected lockfile.');
      current.import = standaloneImport(directory);
      // Smart dependency detection can follow optional peer imports into ancestor workspaces.
      // The clean stage already contains only the locked runtime tree, so copy that tree explicitly.
      current.cli = await cliCheck(directory,{remote:false,standalone:true});
      if (remote) {
        try { current.remoteCli = await cliCheck(directory,{remote:true,standalone:true}); }
        catch (error) {
          current.remoteCli = await readJson(resolve(directory,'build/verification.json'));
          // Rebuild verified local artifacts after a failed remote check; never mark remote checks passed.
          current.cli = await cliCheck(directory,{remote:false,standalone:true});
        }
      } else current.remoteCli = {status:'not-run'};
      const prefix = `${name}-${manifest.version}`;
      const packageArchive = resolve(destination,`${prefix}-package.zip`);
      const archive = new Zip();
      for (const file of releaseFiles) {
        const entry = archive.addFile(file,await readFile(resolve(directory,file)));
        entry.header.time = new Date('2020-01-01T00:00:00Z');
      }
      archive.writeZip(packageArchive);
      current.files = {};
      current.files[basename(packageArchive)] = await inspectZip(packageArchive,environment,'package');
      for (const [source,suffix] of [['build.zip','zapier'],['source.zip','source']]) {
        const output = resolve(destination,`${prefix}-${suffix}.zip`);
        await copyFile(resolve(directory,'build',source),output);
        current.files[basename(output)] = await inspectZip(output,environment,suffix === 'zapier' ? 'zapier':'package');
      }
      const extracted = resolve(destination,'unpacked',name);
      await mkdir(extracted,{recursive:true});
      new Zip(resolve(destination,`${prefix}-zapier.zip`)).extractAllTo(extracted,false);
      current.zapierArchiveImport = standaloneImport(extracted);
      current.status = 'local-passed';
    }
    report.status = 'local-passed';
  } catch (error) {
    report.status = 'failed'; report.error = error.message;
    throw error;
  } finally {
    await writeFile(resolve(destination,'verification.json'),JSON.stringify(report,null,2)+'\n');
    const names = report.packages.flatMap(entry=>Object.keys(entry.files ?? {})).sort();
    const hashes = await Promise.all([...names,'verification.json'].map(async name=>`${sha256(await readFile(resolve(destination,name)))}  ${name}`));
    await writeFile(resolve(destination,'SHA256SUMS'),hashes.join('\n')+'\n');
    console.log(`Release output: ${destination}`);
  }
  return destination;
}
if (isMain(import.meta.url)) await packageRelease({remote:!process.argv.includes('--local-only')});
