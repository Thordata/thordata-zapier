import { record, type FieldSchema, type Scalar } from './types.js';

export const PROTECTED_PARAMETERS = new Set(['engine', 'isjson', 'api_key', 'apikey', 'api-key', 'api_token', 'token', 'authorization', 'origin', 'base_url', 'baseurl', 'endpoint', 'platform', 'source_platform', 'api-source', 'api_source', 'spider_name', 'spider_id', 'spider_parameters', 'spider_errors', 'file_name']);
export function invalid(message = 'The parameters are invalid.'): never {
  throw Object.assign(new Error(message), { code: 'InvalidParameters' });
}
export function blank(value: unknown): boolean { return value === undefined || value === null || typeof value === 'string' && !value.trim(); }
export function parameterObject(input: unknown): Record<string, unknown> {
  let value = input;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { invalid('Parameters must contain a valid JSON object.'); }
  }
  try { return record(value); } catch { return invalid('Parameters must be a plain object with safe keys.'); }
}
function safeJson(value: unknown, active = new WeakSet<object>()): unknown {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value !== 'object' || active.has(value)) invalid();
  active.add(value);
  let result: unknown;
  if (Array.isArray(value)) result = value.map(entry => safeJson(entry, active));
  else result = Object.fromEntries(Object.entries(parameterObject(value)).map(([key, entry]) => [key, safeJson(entry, active)]));
  active.delete(value);
  return result;
}
export function fieldValue(field: FieldSchema, input: unknown): Scalar {
  if (field.wireType === 'object') return JSON.stringify(safeJson(parameterObject(input)));
  if (field.wireType === 'array') {
    const separator = ['cr', 'lr'].includes(field.key) ? '|' : ',';
    let value = input;
    if (typeof value === 'string') {
      try { value = value.trim().startsWith('[') ? JSON.parse(value) : value.split(separator); } catch { invalid(); }
    }
    if (!Array.isArray(value)) invalid();
    return value.map(entry => {
      const normalized = fieldValue({ ...field, wireType: undefined }, entry);
      return field.key === 'cr' && /^[a-z]{2}$/iu.test(String(normalized)) ? `country${String(normalized).toUpperCase()}` : normalized;
    }).join(separator);
  }
  let value: Scalar;
  if (field.type === 'number' || field.type === 'integer') {
    value = typeof input === 'number' ? input : typeof input === 'string' && input.trim() ? Number(input) : NaN;
    if (!Number.isFinite(value) || field.type === 'integer' && !Number.isSafeInteger(value)) invalid(`The ${field.label} field must be a valid number.`);
  } else if (field.type === 'boolean') {
    if (typeof input === 'boolean') value = input;
    else if (input === 1 || input === 'true' || input === '1') value = true;
    else if (input === 0 || input === 'false' || input === '0') value = false;
    else invalid(`The ${field.label} field must be a boolean.`);
  } else {
    if (typeof input !== 'string' && typeof input !== 'boolean' && !(typeof input === 'number' && Number.isFinite(input))) invalid(`The ${field.label} field must be text.`);
    value = String(input);
  }
  if (field.choices && !Object.hasOwn(field.choices, String(value))) invalid(`The ${field.label} field contains an unsupported choice.`);
  return value;
}
