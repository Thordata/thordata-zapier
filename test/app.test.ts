import { existsSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

it.each(['thordata-zapier', 'thordata-zapier-testenv'])('defines the %s standalone package', name => {
  expect(existsSync(`${name}/package.json`)).toBe(true);
  const manifest = JSON.parse(readFileSync(`${name}/package.json`, 'utf8'));
  expect(manifest.name).toBe(name);
  expect(manifest.main).toBe('dist/index.js');
  expect(manifest.dependencies['zapier-platform-core']).toBe('19.3.0');
});
