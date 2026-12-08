import type { EnvironmentConfig } from '../../src/config/types.js';
export const environment: EnvironmentConfig = Object.freeze({
  id: 'test', apiOrigin: 'http://api-dev-test.thordata.com', scraperOrigin: 'http://serp-dev-test.thordata.com',
  serpPath: '/request_testasdadsa', appTitle: 'Thordata Test', operationBudgetMs: 25000,
  schemaTimeoutMs: 3000, maxInlineBytes: 1048576, maxDownloadBytes: 10485760,
});
