export interface EnvironmentConfig {
  readonly id: 'test' | 'production';
  readonly apiOrigin: string;
  readonly scraperOrigin: string;
  readonly serpPath: '/request_testasdadsa' | '/request';
  readonly appTitle: 'Thordata Test' | 'Thordata';
  readonly operationBudgetMs: number;
  readonly schemaTimeoutMs: number;
  readonly maxInlineBytes: number;
  readonly maxDownloadBytes: number;
}
