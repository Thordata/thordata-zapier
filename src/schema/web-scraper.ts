import { normalizeField } from './fields.js';
import {englishLabel} from './presentation.js';
import { array, record, safeKey, schemaData, schemaError, type WebOperation, type WebSchema } from './types.js';
export type { WebOperation, WebSchema } from './types.js';

function operationFrom(data:Record<string,unknown>): WebOperation {
  const id=safeKey(data.spider_id);
  const host=data.spider_name;
  if(typeof host!=='string'||!/(?=^.{1,253}$)^[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/iu.test(host)||host.includes('..'))throw schemaError();
  return {id,host,name:`${host}: ${englishLabel(data.name,id)}`};
}
function metadata(data: Record<string, unknown>, operation: WebOperation): void {
  if (data.spider_id !== operation.id || data.spider_name !== operation.host || data.product_type !== 'text' || data.execution_path !== '/builder') throw schemaError();
}
export function normalizeWebOperations(payload: unknown): WebOperation[] {
  const data = schemaData(payload);
  if (!['web_scraper','web_scraper_sdk'].includes(String(data.resource))) throw schemaError();
  const entries = array(data.operations).map(record);
  const seen=new Set<string>();
  const result:WebOperation[]=[];
  for(const entry of entries){
    const operation=operationFrom(entry);
    if(seen.has(operation.id)||entry.value!==operation.id)throw schemaError();
    seen.add(operation.id);
    if(!['text','video','audio'].includes(String(entry.product_type))||!['/builder','/video_builder'].includes(String(entry.execution_path)))throw schemaError();
    if(entry.product_type!=='text'||entry.execution_path!=='/builder'||entry.enabled===false||entry.disabled===true)continue;
    result.push(operation);
  }
  return result;
}
export function normalizeWebSchema(payload: unknown, id: string, expected?:WebOperation): WebSchema {
  const data = schemaData(payload);
  const operation=expected??operationFrom(data);
  if(operation.id!==id)throw schemaError();
  if (data.resource !== 'web_scraper') throw schemaError();
  metadata(data, operation);
  if (data.enabled === false || data.disabled === true) throw schemaError('The selected operation is unavailable.', 'OperationUnavailable');
  for (const key of ['general_parameters', 'validation_rules']) if (array(data[key]).length) throw schemaError();
  const warnings = array(data.warnings).map(record);
  if (warnings.some(warning => typeof warning.key!=='string'||warning.message !== 'invalid string default')) throw schemaError();
  const fields = array(data.parameters).map(value => {
    const raw = record(value);
    if (array(raw.operators).length) throw schemaError();
    const corrected = warnings.some(warning=>warning.key===raw.key) ? { ...raw, default_value: null } : raw;
    const field = normalizeField(corrected, true);
    return field;
  });
  const keys = fields.map(field => field.key);
  if (new Set(keys).size !== keys.length || warnings.some(warning=>!keys.includes(String(warning.key)))) throw schemaError();
  return { ...operation, fields };
}
