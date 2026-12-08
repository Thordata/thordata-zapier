import { englishLabel, englishText } from './presentation.js';
import { normalizeSerpSchema } from './serp.js';
import { normalizeWebOperations, normalizeWebSchema } from './web-scraper.js';
import { array, record } from './types.js';
export { normalizeSerpSchema, normalizeWebOperations, normalizeWebSchema };
export { isTransientSchemaError } from './repository.js';

export function englishSnapshot(payload: unknown): unknown {
  if (Array.isArray(payload)) return payload.map(englishSnapshot);
  if (payload === null || typeof payload !== 'object') return payload;
  const raw = record(payload);
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw)) {
    if (['label', 'name'].includes(key)) result[key] = englishLabel(value, String(raw.key ?? raw.value ?? raw.spider_id ?? 'option'));
    else if (['description', 'placeholder'].includes(key)) { if (englishText(value)) result[key] = value; }
    else if (key === 'msg') result[key] = 'ok';
    else result[key] = englishSnapshot(value);
  }
  return result;
}
export function supportedOperationsSnapshot(payload: unknown): unknown {
  const available = normalizeWebOperations(payload);
  const root = record(englishSnapshot(payload));
  const data = record(root.data);
  data.operations = array(data.operations).filter(value => available.some(operation => operation.id === record(value).spider_id));
  return root;
}
