import ts from 'typescript';
import { readFile, readdir } from 'node:fs/promises';
import { resolve, extname, relative } from 'node:path';
import { root, isMain } from './build.mjs';

const han = /\p{Script=Han}/u;
export function languageIssues(text, filename) {
  const issues = [];
  if (han.test(text)) issues.push(`${filename}: raw Han text in authored content`);
  if (/\.(?:[cm]?[jt]sx?|json)$/.test(filename)) {
    const source = ts.createSourceFile(filename,text,ts.ScriptTarget.Latest,true,filename.endsWith('.json') ? ts.ScriptKind.JSON : ts.ScriptKind.TS);
    const inspect = node => {
      if ((ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) && han.test(node.text)) {
        const position = source.getLineAndCharacterOfPosition(node.getStart(source));
        issues.push(`${filename}:${position.line+1}: decoded Han text in authored literal`);
      }
      ts.forEachChild(node,inspect);
    };
    inspect(source);
  }
  return issues;
}
export async function checkLanguage(directory = root) {
  const issues = [];
  const excluded = new Set(['node_modules','artifacts','evidence','.git','coverage','build']);
  const visit = async current => {
    for (const entry of await readdir(current,{withFileTypes:true})) {
      const path = resolve(current,entry.name);
      const rel = relative(directory,path).replaceAll('\\','/');
      if (entry.isDirectory()) { if (!excluded.has(entry.name)) await visit(path); continue; }
      if (entry.isSymbolicLink()) continue;
      if (rel === 'RESEARCH.md' || rel === 'package-lock.json') continue;
      // Only non-executable, explicitly identified payload fixtures may contain Unicode data.
      if (/^test\/fixtures\/payloads\/.+\.(json|ndjson|txt)$/.test(rel)) continue;
      if (!['.ts','.js','.mjs','.cjs','.json','.md'].includes(extname(path)) && entry.name !== 'LICENSE') continue;
      issues.push(...languageIssues(await readFile(path,'utf8'),rel));
    }
  };
  await visit(directory);
  if (issues.length) throw new Error(issues.join('\n'));
  console.log('Language check passed for authored source, documentation, schemas, and available bundles.');
}
if (isMain(import.meta.url)) await checkLanguage();
