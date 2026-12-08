import { englishLabel, englishText } from './presentation.js';
import { array, record, safeKey, scalar, schemaError, type FieldSchema } from './types.js';

export function normalizeField(value: unknown, web = false): FieldSchema {
  const raw = record(value);
  const key = safeKey(raw.key);
  const controls: Record<string, string> = { string: 'input', number: 'number', integer: 'number', options: 'select', array: 'multi_select', boolean: 'switch', object: 'json' };
  if (typeof raw.type !== 'string' || controls[raw.type] !== raw.control || typeof raw.required !== 'boolean' || !web && typeof raw.visible !== 'boolean') throw schemaError();
  const field: FieldSchema = { key, label: englishLabel(raw.label, key), type: ['number', 'integer', 'boolean'].includes(raw.type) ? raw.type as FieldSchema['type'] : 'string', required: raw.required, visible: web || raw.visible === true };
  if (raw.type === 'array' || raw.type === 'object') field.wireType = raw.type;
  if (englishText(raw.description)) field.description = raw.description;
  if (raw.type === 'array') field.description = `${field.description ?? ''} Enter values as a JSON array or separated by ${['cr', 'lr'].includes(key) ? 'pipes' : 'commas'}.`.trim();
  if (raw.type === 'object') field.description = `${field.description ?? ''} Enter a JSON object.`.trim();
  if (raw.options !== undefined) {
    const options = array(raw.options);
    const choices: Record<string, string> = Object.create(null);
    for (const entry of options) {
      const option = record(entry);
      const wire = String(scalar(option.value));
      if (Object.hasOwn(choices, wire) || ['__proto__', 'prototype', 'constructor'].includes(wire)) throw schemaError();
      choices[wire] = englishLabel(option.label, wire);
    }
    if (options.length) field.choices = choices;
  }
  if (raw.type === 'options' && !field.choices) throw schemaError();
  if (raw.default_value !== undefined && raw.default_value !== null) {
    const defaultValue = raw.default_value;
    if (raw.type === 'object') field.default = JSON.stringify(record(defaultValue));
    else if (raw.type === 'array') field.default = array(defaultValue).map(value => String(scalar(value))).join(['cr', 'lr'].includes(key) ? '|' : ',');
    else {
      const normalized = scalar(defaultValue);
      if (field.choices && !Object.hasOwn(field.choices, String(normalized))) throw schemaError();
      if (!field.choices && typeof normalized !== field.type && !(field.type === 'integer' && typeof normalized === 'number' && Number.isSafeInteger(normalized))) throw schemaError();
      field.default = normalized;
    }
  }
  if (raw.show_when !== undefined) {
    const condition = record(raw.show_when);
    if (!['equals', 'not_equals', 'in', 'not_in'].includes(String(condition.operator))) throw schemaError();
    field.showWhen = { field: safeKey(condition.field), operator: condition.operator as NonNullable<FieldSchema['showWhen']>['operator'], values: array(condition.values).map(scalar) };
  }
  return field;
}
