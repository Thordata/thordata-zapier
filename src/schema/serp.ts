import { normalizeField } from './fields.js';
import { englishLabel } from './presentation.js';
import { array, record, safeKey, schemaData, schemaError, type EngineSchema, type SerpSchema } from './types.js';
export type { EngineSchema, FieldSchema, SerpSchema } from './types.js';

export function normalizeSerpSchema(payload: unknown): SerpSchema {
  const data = schemaData(payload);
  if (data.audience !== 'is_serp_old=0') throw schemaError();
  const seen = new Set<string>();
  const engines: EngineSchema[] = [];
  for (const categoryValue of array(data.categories)) {
    const category = record(categoryValue);
    for (const value of array(category.engines)) {
      const raw = record(value);
      const key = safeKey(raw.key);
      if (seen.has(key)) throw schemaError();
      seen.add(key);
      if (raw.enabled === false || raw.disabled === true) continue;
      const fields = array(raw.groups).flatMap(group => array(record(group).fields)).map(value => normalizeField(value));
      const fieldKeys = fields.map(field => field.key);
      if (new Set(fieldKeys).size !== fields.length) throw schemaError();
      const queryField = safeKey(raw.query_field);
      if (!fieldKeys.includes(queryField)) throw schemaError();
      for (const field of fields) if (field.showWhen && !fieldKeys.includes(field.showWhen.field)) throw schemaError();
      const categoryName = englishLabel(category.name, safeKey(category.key));
      const engine: EngineSchema = { key, name: `${categoryName} ${englishLabel(raw.name, key)}`, queryField, fields };
      if (raw.validation_rules !== undefined) engine.validationRules = array(raw.validation_rules).map(value => {
        const rule = record(value);
        if (!['required_any_of', 'mutually_exclusive'].includes(String(rule.type))) throw schemaError();
        const keys = array(rule.fields).map(safeKey);
        if (!keys.length || keys.some(key => !fieldKeys.includes(key))) throw schemaError();
        return { type: rule.type as 'required_any_of' | 'mutually_exclusive', fields: keys };
      });
      engines.push(engine);
    }
  }
  return { engines };
}
