export type Scalar = string | number | boolean;
export interface FieldSchema {
  key: string;
  label: string;
  type: 'string' | 'integer' | 'number' | 'boolean';
  required: boolean;
  visible: boolean;
  choices?: Record<string, string>;
  default?: Scalar;
  description?: string;
  wireType?: 'array' | 'object';
  showWhen?: { field: string; operator: 'equals' | 'not_equals' | 'in' | 'not_in'; values: Scalar[] };
}
export interface EngineSchema {
  key: string;
  name: string;
  queryField: string;
  fields: FieldSchema[];
  validationRules?: { type: 'required_any_of' | 'mutually_exclusive'; fields: string[] }[];
}
export interface SerpSchema { engines: EngineSchema[] }
export interface WebOperation { id: string; name: string; host: string }
export interface WebSchema extends WebOperation { fields: FieldSchema[] }

export function schemaError(message = 'The schema is incompatible or unavailable.', code = 'SchemaUnavailable'): Error & { code: string } {
  return Object.assign(new Error(message), { code });
}
export function record(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) throw schemaError();
  for (const key of Reflect.ownKeys(value)) {
    if (typeof key !== 'string' || ['__proto__', 'prototype', 'constructor'].includes(key) || !Object.hasOwn(Object.getOwnPropertyDescriptor(value, key)!, 'value')) throw schemaError();
  }
  return value as Record<string, unknown>;
}
export function array(value: unknown): unknown[] {
  if (!Array.isArray(value)) throw schemaError();
  return value;
}
export function safeKey(value: unknown): string {
  if (typeof value !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(value) || ['__proto__', 'prototype', 'constructor'].includes(value)) throw schemaError();
  return value;
}
export function scalar(value: unknown): Scalar {
  if (typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number' && Number.isFinite(value)) return value;
  throw schemaError();
}
export function schemaData(value: unknown): Record<string, unknown> {
  const root = record(value);
  if (root.code !== 0) throw schemaError('The selected operation is unavailable.', 'OperationUnavailable');
  const data = record(root.data);
  if (data.schema_version !== '1') throw schemaError('The schema version is unsupported.');
  return data;
}
