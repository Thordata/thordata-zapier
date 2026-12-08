const messages = {
  MissingCredential: 'Add the required credential to your Thordata connection.',
  AuthenticationFailed: 'Authentication failed. Reconnect your Thordata account.',
  InsufficientBalance: 'Your Thordata account needs additional credits.',
  SubscriptionExpired: 'Your Thordata plan has expired. Renew the plan before running this action.',
  UsageLimitExceeded: 'Your Thordata API key has reached its usage limit. Update its quota before running this action.',
  PermissionDenied: 'Your account does not have access to this operation.',
  InvalidParameters: 'Check the required fields and permitted values.',
  InvalidResponse: 'Thordata returned an incompatible response.',
  TaskNotReady: 'The task is still running. Retrieve results later using the same task ID.',
  TaskFailed: 'The task failed or returned only error records.',
  SubmissionUnknown: 'Submission outcome is unknown. Check your Thordata task history before submitting again.',
  ResultTooLarge: 'The result exceeds the supported size. Use file mode or reduce the task size.',
  OperationUnavailable: 'This operation is unavailable. Refresh the fields or update the integration.',
  SchemaUnavailable: 'The field schema is unavailable or incompatible. Refresh the fields or update the integration.',
  RequestTimeout: 'The request exceeded the available execution time.',
  RequestFailed: 'The Thordata request failed. Check the service and try again.',
  RateLimited: 'The service is temporarily rate limited.',
} as const;
export type ErrorCode = keyof typeof messages;
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly status?: number;
  constructor(code: ErrorCode, status?: number) { super(messages[code]); this.name = 'ThordataError'; this.code = code; this.status = status; }
}
export function errorForStatus(value: unknown, fallback: ErrorCode = 'InvalidResponse'): AppError {
  const status = Number(value);
  const code: ErrorCode = [401,10013,10014,10047,10048].includes(status) ? 'AuthenticationFailed'
    : status === 402 ? 'InsufficientBalance' : status === 403 ? 'PermissionDenied'
    : status === 429 ? 'RateLimited' : fallback;
  return new AppError(code, Number.isFinite(status) ? status : undefined);
}
export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}
