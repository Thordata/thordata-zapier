import type { EnvironmentConfig } from '../../src/config/types.js';
export const environment: EnvironmentConfig = Object.freeze({
  id: 'production', apiOrigin: 'https://api.thordata.com', scraperOrigin: 'https://scraperapi.thordata.com',
  serpPath: '/request', appTitle: 'Thordata', operationBudgetMs: 25000,
  schemaTimeoutMs: 3000, maxInlineBytes: 1048576, maxDownloadBytes: 10485760,
});
