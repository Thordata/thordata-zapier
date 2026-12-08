import { expect, it } from 'vitest';
import { environment as testEnvironment } from '../thordata-zapier-testenv/src/environment.js';
import { environment as productionEnvironment } from '../thordata-zapier/src/environment.js';
it('isolates fixed service URLs', () => {
  expect(new URL(testEnvironment.serpPath, testEnvironment.scraperOrigin).href).toBe('http://serp-dev-test.thordata.com/request_testasdadsa');
  expect(new URL(productionEnvironment.serpPath, productionEnvironment.scraperOrigin).href).toBe('https://scraperapi.thordata.com/request');
  expect(Object.isFrozen(testEnvironment)).toBe(true);
  expect(Object.isFrozen(productionEnvironment)).toBe(true);
});
