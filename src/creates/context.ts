import type { Bundle,ZObject,PlainInputField } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import type { FieldSchema } from '../schema/types.js';
import { createClient } from '../http/request.js';
import { createSchemaRepository,createSchemaState } from '../schema/repository.js';

export interface Snapshots { serp: unknown; web: unknown }
const states = new WeakMap<Snapshots,ReturnType<typeof createSchemaState>>();
export function context(z: ZObject,bundle: Bundle,env: EnvironmentConfig,snapshots: Snapshots) {
  const client = createClient(z,bundle.authData,env);
  let state = states.get(snapshots);
  if (!state) {state=createSchemaState();states.set(snapshots,state);}
  const repository = createSchemaRepository(env.id,snapshots,url => client.publicJson(url),env.apiOrigin,state);
  const withinBudget = async <T>(work: Promise<T>): Promise<T> => {
    let timer: ReturnType<typeof setTimeout>;
    try {
      const value = await Promise.race([work,new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(new Error('The schema request exceeded the execution budget.')),client.remaining());})]);
      client.remaining();
      return value;
    } finally {clearTimeout(timer!);}
  };
  const schema = {serp:()=>withinBudget(repository.serp()),web:(operation:string)=>withinBudget(repository.web(operation)),operations:()=>withinBudget(repository.operations())};
  return {client,schema};
}
export function inputFields(fields: FieldSchema[], reserved: string[], values: Record<string,unknown> = {}): PlainInputField[] {
  return fields.filter(field => {
    if (!field.visible || reserved.includes(field.key)) return false;
    if (!field.showWhen) return true;
    const condition = field.showWhen;
    const current = values[condition.field] ?? fields.find(item=>item.key===condition.field)?.default;
    if (typeof current === 'string' && current.includes('{{')) return true;
    const match = condition.values.some(value=>String(value)===String(current));
    return ['not_equals','not_in'].includes(condition.operator) ? !match : match;
  }).map(field => ({
    key:field.key,label:field.label,type:field.wireType ? 'string' : field.type,
    required:field.required && !field.showWhen,
    ...(fields.some(item=>item.showWhen?.field===field.key) ? {altersDynamicFields:true} : {}),
    ...(field.default !== undefined ? {default:String(field.default)} : {}),
    ...(field.choices && !field.wireType ? {choices:field.choices} : {}),
    ...(field.description ? {helpText:field.description} : {}),
  }));
}
