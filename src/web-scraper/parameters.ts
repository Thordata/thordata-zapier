import { blank, fieldValue, invalid, parameterObject } from '../schema/parameters.js';
import type { FieldSchema, Scalar, WebSchema } from '../schema/types.js';

// A conditional field is only shown, required, and submitted while its
// condition holds, exactly like the SERP form. Effective values combine the
// schema defaults with what the user mapped so a hidden controller still
// resolves the same way the editor did.
function active(field: FieldSchema, effective: Record<string, unknown>): boolean {
  if (!field.showWhen) return true;
  const condition = field.showWhen;
  const matches = condition.values.some(value => String(value) === String(effective[condition.field]));
  return ['not_equals', 'not_in'].includes(condition.operator) ? !matches : matches;
}

export function buildWebParameters(schema: WebSchema, values: unknown): Record<string, Scalar> {
  const input = parameterObject(values);
  if (Object.keys(input).some(key => !schema.fields.some(field => field.key === key))) invalid('The operation contains an unsupported parameter.');
  const defaults = Object.fromEntries(schema.fields.filter(field => field.visible && field.default !== undefined).map(field => [field.key, field.default]));
  const effective = { ...defaults, ...input };
  const result: Record<string, Scalar> = {};
  for (const field of schema.fields) {
    if (!field.visible || !active(field, effective)) continue;
    const value = Object.hasOwn(input, field.key) ? input[field.key] : field.default;
    if (blank(value)) { if (field.required) invalid(`The ${field.label} field is required.`); continue; }
    if (['page_turning', 'num_of_posts'].includes(field.key)) {
      if (!['string', 'number'].includes(typeof value) || !/^\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value)) || Number(value) < 1) invalid(`The ${field.label} field must be a positive whole number.`);
      result[field.key] = fieldValue(field,field.type==='string'?String(Number(value)):Number(value));
    } else {
      if (field.type === 'string' && typeof value !== 'string') invalid(`The ${field.label} field must be text.`);
      result[field.key] = fieldValue(field, value);
      if (['url', 'job_url'].includes(field.key)) {
        try {
          const url = new URL(String(value));
          if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || typeof value !== 'string' || value.trim() !== value) invalid();
        } catch { invalid(`The ${field.label} field must be an HTTP or HTTPS URL without credentials.`); }
      }
    }
  }
  return result;
}
