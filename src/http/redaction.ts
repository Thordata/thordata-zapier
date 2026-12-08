const forbidden = /^(?:api[_-]?key|access[_-]?token|authorization|sign|password|secret|__proto__|constructor|prototype)$/iu;
export function redact(value: unknown, secrets: string[]): unknown {
  if (typeof value === 'string') {
    let result = value.replace(/https?:\/\/[^\s"<>]*(?:api_key|access_token|authorization|sign|token)=[^\s"<>]*/giu, '[redacted URL]');
    for (const secret of secrets.filter(Boolean)) {
      result = result.split(secret).join('[redacted]').split(encodeURIComponent(secret)).join('[redacted]');
    }
    return result;
  }
  if (Array.isArray(value)) return value.map(item => redact(item, secrets));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !forbidden.test(key)).map(([key, item]) => [String(redact(key, secrets)), redact(item, secrets)]));
  return value;
}
