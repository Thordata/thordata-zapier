import { normalizeSerpSchema } from './serp.js';
import { normalizeWebOperations, normalizeWebSchema } from './web-scraper.js';
import { record, schemaError, type SerpSchema, type WebOperation, type WebSchema } from './types.js';

export function isTransientSchemaError(error: unknown): boolean {
  const source = error as { status?: unknown; statusCode?: unknown; code?: unknown; response?: { status?: unknown }; cause?: { code?: unknown } } | null;
  const status = Number(source?.status ?? source?.statusCode ?? source?.response?.status ?? source?.code);
  if (status) return status === 408 || status === 429 || status >= 500 && status < 600;
  return ['ECONNABORTED', 'ECONNRESET', 'ECONNREFUSED', 'ENOTFOUND', 'EAI_AGAIN', 'ETIMEDOUT', 'ESOCKETTIMEDOUT', 'UND_ERR_CONNECT_TIMEOUT', 'UND_ERR_HEADERS_TIMEOUT'].includes(String(source?.code ?? source?.cause?.code));
}
export function createSchemaState() {
  return {cache:new Map<string,{value:unknown;time:number}>(),blocked:new Map<string,Error>(),flights:new Map<string,Promise<unknown>>(),catalogs:new Map<string,WebOperation[]>(),sdkObserved:new Set<string>(),revisions:new Map<string,number>()};
}
export function createSchemaRepository(environmentId: string, snapshots: { serp: unknown; web: unknown }, fetcher: (url: string) => Promise<unknown>, apiOrigin: string, state = createSchemaState()) {
  const origin = new URL(apiOrigin);
  if (!['test','production'].includes(environmentId) || (environmentId === 'production' && origin.protocol !== 'https:') || origin.pathname !== '/' || origin.search || origin.username || origin.password) throw schemaError('The schema environment configuration is invalid.');
  const {cache,blocked,flights} = state;
  const catalogKey=`${environmentId}:${origin.origin}:sdk-operations`;
  async function fetchPublic(path: string): Promise<unknown> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      const payload = await Promise.race([
        fetcher(new URL(path, origin).href),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject({ code: 'ETIMEDOUT' }), 3_000); }),
      ]);
      const envelope = record(payload);
      if (isTransientSchemaError({ status: envelope.code })) throw { status: envelope.code };
      return payload;
    } finally { if (timer) clearTimeout(timer); }
  }
  async function load<T>(id: string, path: string, normalize: (value: unknown) => T, fallback: () => T, current=()=>true): Promise<T> {
    const key = `${environmentId}:${origin.origin}:${id}`;
    const previous = cache.get(key);
    if (!blocked.has(key) && previous && Date.now() - previous.time < 300_000) return previous.value as T;
    if (flights.has(key)) return flights.get(key) as Promise<T>;
    const flight = (async () => {
      try {
        const value = normalize(await fetchPublic(path));
        if(!current())throw schemaError('The selected operation is unavailable.','OperationUnavailable');
        blocked.delete(key);
        cache.set(key, { value, time: Date.now() });
        return value;
      } catch (error) {
        if(!current())throw schemaError('The selected operation is unavailable.','OperationUnavailable');
        if (isTransientSchemaError(error) && !blocked.has(key)) return previous ? previous.value as T : fallback();
        const safe = (error as { code?: string })?.code === 'OperationUnavailable'
          ? schemaError('The selected operation is unavailable.', 'OperationUnavailable') : schemaError();
        blocked.set(key, safe);
        cache.delete(key);
        throw safe;
      }
    })();
    flights.set(key, flight);
    try { return await flight; } finally { flights.delete(key); }
  }
  async function operations(): Promise<WebOperation[]> {
    if(flights.has(catalogKey))return flights.get(catalogKey) as Promise<WebOperation[]>;
    const flight=(async()=>{
      let payload:unknown;
      try{
        payload=await fetchPublic('/web-scraper/sdk/operations');
        if(record(record(payload).data).resource!=='web_scraper_sdk')throw schemaError();
        state.sdkObserved.add(catalogKey);
      }catch(error){
        const source=error as {status?:unknown};
        const bundled=record(snapshots.web).operations;
        const legacy=record(record(bundled).data).resource==='web_scraper';
        if(environmentId==='production'&&Number(source.status)===404&&!state.sdkObserved.has(catalogKey)&&legacy)payload=bundled;
        else throw schemaError();
      }
      const result=normalizeWebOperations(payload);
      const previous=state.catalogs.get(catalogKey)??[];
      state.catalogs.set(catalogKey,result);
      for(const id of new Set([...previous,...result].map(operation=>operation.id))){
        const key = `${environmentId}:${origin.origin}:web:${id}`;
        if(JSON.stringify(result.find(entry=>entry.id===id))!==JSON.stringify(previous.find(entry=>entry.id===id))){
          state.revisions.set(key,(state.revisions.get(key)??0)+1);
          for(const entry of cache.keys())if(entry.startsWith(key+':'))cache.delete(entry);
          for(const entry of blocked.keys())if(entry.startsWith(key+':'))blocked.delete(entry);
        }
      }
      return result;
    })();
    flights.set(catalogKey,flight);
    try{return await flight;}finally{flights.delete(catalogKey);}
  }
  return {
    serp: (): Promise<SerpSchema> => load('serp', '/serp/playground/schema?lang=en', normalizeSerpSchema, () => normalizeSerpSchema(snapshots.serp)),
    operations,
    async web(operation: string): Promise<WebSchema> {
      const available = await operations();
      const selected=available.find(entry=>entry.id===operation);
      if (!selected) throw schemaError('The selected operation is unavailable.', 'OperationUnavailable');
      const revisionKey=`${environmentId}:${origin.origin}:web:${operation}`;
      const revision=state.revisions.get(revisionKey);
      const current=()=>state.revisions.get(revisionKey)===revision;
      const schema = await load(`web:${operation}:${revision}`, `/web-scraper/schema/parameters?spider_id=${encodeURIComponent(operation)}`, value => normalizeWebSchema(value, operation,selected), () => {
        const bundled = record(snapshots.web);
        if (!normalizeWebOperations(bundled.operations).some(entry => entry.id === operation)) throw schemaError('The selected operation is unavailable.', 'OperationUnavailable');
        return normalizeWebSchema(record(bundled.parameters)[operation], operation,selected);
      },current);
      if (!current()) throw schemaError('The selected operation is unavailable.', 'OperationUnavailable');
      return schema;
    },
  };
}
