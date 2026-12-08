import { blank, fieldValue, invalid, parameterObject, PROTECTED_PARAMETERS } from '../schema/parameters.js';
import type { EngineSchema, Scalar } from '../schema/types.js';

export function buildSerpParameters(engine: EngineSchema, values: Record<string, unknown>, extra?: unknown): Record<string, Scalar> {
  const input = parameterObject(values);
  const additional = extra !== undefined && extra !== '' ? parameterObject(extra) : {};
  const effective = {...Object.fromEntries(engine.fields.filter(field=>field.visible && field.default!==undefined).map(field=>[field.key,field.default])),...input,...additional};
  const active = (field: EngineSchema['fields'][number]) => {
    if (!field.showWhen) return true;
    const matches = field.showWhen.values.some(value=>String(value)===String(effective[field.showWhen!.field]));
    return ['not_equals','not_in'].includes(field.showWhen.operator) ? !matches : matches;
  };
  const result: Record<string, Scalar> = {};
  for (const field of engine.fields) {
    if (!field.visible || !active(field) || PROTECTED_PARAMETERS.has(field.key.toLowerCase())) continue;
    const value = Object.hasOwn(input, field.key) ? input[field.key] : field.default;
    if (!blank(value)) result[field.key] = fieldValue(field, value);
  }
  if (extra !== undefined && extra !== '') {
    for (const [key, value] of Object.entries(additional)) {
      if (!/^[A-Za-z][A-Za-z0-9_.-]*$/.test(key) || PROTECTED_PARAMETERS.has(key.toLowerCase())) invalid('Extra parameters cannot replace protected request controls.');
      if (blank(value)) { delete result[key]; continue; }
      const field = engine.fields.find(field => field.key === key);
      if (field && !active(field)) continue;
      if (field) result[key] = fieldValue(field, value);
      else {
        if (typeof value !== 'string' && typeof value !== 'boolean' && !(typeof value === 'number' && Number.isFinite(value))) invalid('Extra parameters must contain scalar values.');
        result[key] = value;
      }
    }
  }
  for (const field of engine.fields) {
    if (field.showWhen) {
      const condition = field.showWhen;
      const matches = condition.values.some(value => String(value) === String(result[condition.field]));
      const active = ['not_equals', 'not_in'].includes(condition.operator) ? !matches : matches;
      if (!active) { delete result[field.key]; continue; }
    }
    if (field.required && blank(result[field.key])) invalid(`The ${field.label} field is required.`);
  }
  for (const rule of engine.validationRules ?? []) {
    if (rule.type === 'mutually_exclusive') for (const key of rule.fields) {
      if (result[key] === false || ['false', '0', 'off'].includes(String(result[key]))) delete result[key];
    }
    const count = rule.fields.filter(key => !blank(result[key])).length;
    if (rule.type === 'required_any_of' ? count === 0 : count > 1) invalid('The selected engine requires a valid combination of query fields.');
  }
  result.engine = engine.key;
  result.isjson = 1;
  if (blank(result.json)) result.json = '1';
  if (!['1', '3', '4', '5'].includes(String(result.json))) invalid('The JSON output mode is unsupported.');
  if (String(result.json) === '5') result.render_js = true;
  if (['google', 'google_ai_mode', 'google_web', 'google_shopping', 'google_local', 'google_videos', 'google_images', 'google_jobs', 'bing'].includes(engine.key) && !result.uule && result.location) {
    const location = String(result.location);
    if (![...location].some(character => character.charCodeAt(0) > 255)) result.uule = `w+CAIQICI${'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'[location.length % 52]}${Buffer.from(location, 'latin1').toString('base64').replace(/=+$/, '')}`;
  }
  return result;
}
