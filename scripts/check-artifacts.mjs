import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, basename } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { root, packages, docs, expectedActions, isMain, readJson, sha256 } from './build.mjs';

export const releaseFiles = ['package.json','package-lock.json','dist/index.js',...docs];
const forbidden = /(^|\/)(?:\.env(?:\..*)?|\.zapierapprc|RESEARCH\.md|DEVELOPMENT\.md|evidence|test|tests|fixtures|\.git)(?:\/|$)|\.map$/i;
const origins = {production:['https://api.thordata.com','https://scraperapi.thordata.com'],test:['http://api-dev-test.thordata.com','http://serp-dev-test.thordata.com']};
export function inspectArchiveEntries(entries, environment, kind = 'package') {
  if (!packages[environment]) throw new Error('Unknown artifact environment.');
  for (const {name:rawName,text = ''} of entries) {
    const name = rawName.replaceAll('\\','/');
    if (name.startsWith('/') || /^[a-z]:/i.test(name) || name.split('/').includes('..')) throw new Error(`Unsafe archive path: ${name}`);
    // Runtime dependencies are vendor code, not authored source or test payloads.
    const dependency = kind === 'zapier' && name.startsWith('node_modules/');
    if (!dependency && forbidden.test(name)) throw new Error(`Private or excluded file: ${name}`);
    if (!dependency && kind === 'package' && !releaseFiles.includes(name)) throw new Error(`File is outside the release allowlist: ${name}`);
    if (!dependency && origins[environment === 'test' ? 'production':'test'].some(origin=>text.includes(origin))) throw new Error(`Opposite environment endpoint in ${name}`);
    if (!dependency && /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/.test(text)) throw new Error(`Private key in ${name}`);
    if (!dependency && /(?:sk-proj-|sk_live_|ghp_)[a-zA-Z0-9_-]{16,}/.test(text)) throw new Error(`Credential pattern in ${name}`);
  }
}
export function inspectBundle(bundle, environment) {
  inspectArchiveEntries([{name:'dist/index.js',text:bundle}],environment);
  for (const origin of origins[environment]) assert.ok(bundle.includes(origin),`Missing configured origin: ${origin}`);
  if (environment === 'production') assert.ok(!bundle.includes('/request_testasdadsa'),'Production bundle includes the test SERP route.');
  else assert.ok(bundle.includes('/request_testasdadsa'),'Missing exact test SERP route.');
  const ast = ts.createSourceFile('index.js',bundle,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const visit = node => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
      if (node.moduleSpecifier) assert.equal(node.moduleSpecifier.text,'zapier-platform-core','The bundle must not import workspace source or undeclared dependencies.');
    }
    ts.forEachChild(node,visit);
  };
  visit(ast);
  assert.ok(!bundle.includes('sourceMappingURL'),'Source maps must not be included.');
}
export async function checkArtifacts() {
  for (const [environment,name] of Object.entries(packages)) {
    const directory = resolve(root,name);
    const manifest = await readJson(resolve(directory,'package.json'));
    assert.equal(manifest.name,name);
    assert.equal(manifest.main,'dist/index.js');
    assert.equal(manifest.exports,'./dist/index.js','CLI ESM wrappers require a standalone package self reference.');
    assert.equal(manifest.type,'module');
    assert.deepEqual(manifest.dependencies,{'zapier-platform-core':'19.3.0'});
    assert.ok(manifest.private,'Both apps remain private at this milestone.');
    const bundle = await readFile(resolve(directory,manifest.main),'utf8');
    inspectBundle(bundle,environment);
    const metadata = await readJson(resolve(directory,'build/metadata.json'));
    assert.equal(metadata.bundleSha256,sha256(bundle),'Build metadata does not match the bundle.');
    inspectArchiveEntries(await Promise.all(['package.json','dist/index.js',...docs].map(async name=>({name,text:await readFile(resolve(directory,name),'utf8')}))),environment);
    const app = (await import(pathToFileURL(resolve(directory,manifest.main)).href)).default;
    assert.deepEqual(Object.keys(app.creates).sort(),expectedActions);
    assert.equal(typeof app.hydrators.taskFile,'function');
    console.log(`Artifact checks passed for ${basename(directory)} (${environment}).`);
  }
}
if (isMain(import.meta.url)) await checkArtifacts();
