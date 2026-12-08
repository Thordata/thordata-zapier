import { describe, expect, it } from 'vitest';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const load = (name: string) => import(`../scripts/${name}.mjs`);

describe('release safeguards', () => {
  it('defines package self references so CLI wrappers cannot resolve workspace symlinks', () => {
    for (const name of ['thordata-zapier','thordata-zapier-testenv']) {
      const manifest = JSON.parse(readFileSync(`${name}/package.json`,'utf8'));
      expect(manifest.exports).toBe('./dist/index.js');
    }
  });
  it('rejects raw and escaped non-English authored literals including templates', async () => {
    const { languageIssues } = await load('check-language');
    const data = String.fromCodePoint(0x4e2d, 0x6587);
    expect(languageIssues(`const label = '${data}';`, 'ui.ts')).not.toHaveLength(0);
    const escape = String.fromCharCode(92);
    expect(languageIssues(`const label = '${escape}u4e2d${escape}u6587';`, 'ui.ts')).not.toHaveLength(0);
    expect(languageIssues('const label = `'+escape+'u{4e2d}${value}`;', 'ui.ts')).not.toHaveLength(0);
    expect(languageIssues('const label = "Search";', 'ui.ts')).toEqual([]);
    expect(languageIssues(JSON.stringify({label:data}), 'ui.json')).not.toHaveLength(0);
  });

  it('rejects archives containing private files or sibling environment definitions', async () => {
    const { inspectArchiveEntries } = await load('check-artifacts');
    expect(() => inspectArchiveEntries([{name:'.env', text:'SECRET=value'}], 'production')).toThrow();
    expect(() => inspectArchiveEntries([{name:'../package.json', text:'{}'}], 'production')).toThrow();
    expect(() => inspectArchiveEntries([{name:'dist/index.js', text:'https://api.thordata.com'}], 'test')).toThrow();
    expect(() => inspectArchiveEntries([{name:'dist/index.js', text:'http://api-dev-test.thordata.com'}], 'production')).toThrow();
    expect(() => inspectArchiveEntries([{name:'README.md', text:'English documentation.'}], 'test')).not.toThrow();
  });

  it('requires exactly four matching actions and authentication fields', async () => {
    const { compareApps } = await load('check-parity');
    const keys = ['run_search','start_data_task','get_task_status','get_task_results'];
    const app = { authentication:{fields:[{key:'connection_name',required:true}]}, creates:Object.fromEntries(keys.map(key=>[key,{key,operation:{inputFields:[{key:'id',required:true}],outputFields:[{key:'status'}]}}])) };
    expect(() => compareApps(app, structuredClone(app))).not.toThrow();
    const changed = structuredClone(app);
    changed.creates.run_search.operation.inputFields[0].required = false;
    expect(() => compareApps(app, changed)).toThrow();
    delete changed.creates.get_task_status;
    expect(() => compareApps(app, changed)).toThrow();
  });

  it('projects the runtime graph without resolving new versions or copying development dependencies', async () => {
    const { standaloneLock } = await load('package-release');
    const lock = JSON.parse(readFileSync('package-lock.json','utf8'));
    const manifest = JSON.parse(readFileSync('thordata-zapier/package.json','utf8'));
    const result = standaloneLock(lock, manifest);
    expect(result.packages[''].name).toBe('thordata-zapier');
    expect(result.packages['node_modules/zapier-platform-core'].version).toBe('19.3.0');
    expect(result.packages['node_modules/vitest']).toBeUndefined();
    expect(result.packages['node_modules/zapier-platform-cli']).toBeUndefined();
    for (const [key, entry] of Object.entries(result.packages) as [string, any][]) {
      if (!key) continue;
      expect(entry.link).not.toBe(true);
      expect(entry.integrity).toBe(lock.packages[key].integrity);
      expect(entry.resolved).toBe(lock.packages[key].resolved);
      expect(entry.dev).toBeUndefined();
    }
    expect(standaloneLock(lock, manifest)).toEqual(result);
    const req = createRequire(import.meta.url);
    expect(req.resolve('zapier-platform-core')).toContain('node_modules');
  });

  it('compares dynamically generated required fields across matching environment selectors', async () => {
    const { compareDynamicFields } = await load('check-parity');
    const make = (required: boolean) => ({creates:{run_search:{operation:{inputFields:[async()=>[{key:'q',type:'string',required}]]}}}});
    await expect(compareDynamicFields(make(true),make(false),'run_search','engine',['google'])).rejects.toThrow();
    await expect(compareDynamicFields(make(true),make(true),'run_search','engine',['google'])).resolves.toBeUndefined();
  });

  it('runs remote validation once before a stage-only build without duplicate remote checks', async () => {
    const { cliArguments } = await load('verify');
    expect(cliArguments({remote:true,standalone:true})).toEqual([
      ['validate'],['build','--skip-dep-install','--disable-dependency-detection','--skip-validation'],
    ]);
    expect(cliArguments({remote:false,build:false})).toEqual([['validate','--without-style']]);
  });
});
