import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { root, packages, isMain, run, readJson, buildPackage } from './build.mjs';
import { checkLanguage } from './check-language.mjs';
import { checkParity } from './check-parity.mjs';
import { checkArtifacts } from './check-artifacts.mjs';
import { checkDocs } from './check-docs.mjs';

export const cli = resolve(root,'node_modules/zapier-platform-cli/src/bin/run');
export function cliArguments({remote = false, build = true, standalone = false} = {}) {
  // Validation immediately precedes build; do not repeat the remote request during bundling.
  return [['validate',...(remote ? []:['--without-style'])],...(build ? [['build','--skip-dep-install',...(standalone ? ['--disable-dependency-detection']:[]),'--skip-validation']]:[])];
}
export async function cliCheck(directory, {remote = false, build = true, standalone = false} = {}) {
  const manifest = await readJson(resolve(directory,'package.json'));
  if (!Object.values(packages).includes(manifest.name)) throw new Error('Refusing to validate the workspace root or an unrelated package.');
  const report = {name:manifest.name,version:manifest.version,remoteChecks:remote ? 'requested':'not-run',commands:[]};
  await mkdir(resolve(directory,'build'),{recursive:true});
  try {
    for (const args of cliArguments({remote,build,standalone})) {
      report.commands.push({command:args.join(' '),...run([cli,...args],directory)});
    }
    report.status = 'passed';
    if (remote) report.remoteChecks = 'passed';
  } catch (error) {
    report.status = 'failed'; report.error = error.message;
    if (error.result) report.commands.push(error.result);
    throw error;
  } finally {
    await writeFile(resolve(directory,'build/verification.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report;
}
export async function verify() {
  run([resolve(root,'node_modules/typescript/bin/tsc'),'--noEmit']);
  run([resolve(root,'node_modules/vitest/vitest.mjs'),'run']);
  for (const environment of Object.keys(packages)) await buildPackage(environment);
  await checkLanguage(); await checkParity(); await checkArtifacts(); await checkDocs();
  for (const name of Object.values(packages)) await cliCheck(resolve(root,name));
  console.log('Local verification passed for both packages. Remote publishing checks and live credentials were not tested.');
}
if (isMain(import.meta.url)) await verify();
