import type { ZObject } from 'zapier-platform-core';
import type { Readable } from 'node:stream';
import type { EnvironmentConfig } from '../config/types.js';
import { AppError, errorForStatus, isRecord } from './errors.js';

export interface AuthData { serp_api_key?: string; web_data_api_token?: string; connection_name?: string }
export type Form = Record<string, string | number | boolean>;
interface ResponseData { status: number; data?: unknown; content?: string; body?: Readable; getHeader?: (name: string) => string | null; finish?: () => void }
export function safeTaskId(value: unknown): string {
  if (typeof value !== 'string' || !/^[\w-]{1,200}$/u.test(value)) throw new AppError('InvalidParameters');
  return value;
}
export function createClient(z: ZObject, auth: AuthData, env: EnvironmentConfig, now = Date.now) {
  const deadline = now() + env.operationBudgetMs;
  const remaining = () => {
    const value = deadline - now();
    if (value <= 0) throw new AppError('RequestTimeout');
    return value;
  };
  const credential = (kind: 'serp' | 'web') => {
    const value = kind === 'serp' ? auth.serp_api_key : auth.web_data_api_token;
    if (typeof value !== 'string' || !value.trim()) throw new AppError('MissingCredential');
    if (value !== value.trim() || /\s/u.test(value)) throw new AppError('InvalidParameters');
    return value;
  };
  const request = async (url: string, options: Record<string, unknown>, mutation = false, publicSchema = false) => {
    const timeout = Math.min(remaining(), publicSchema ? env.schemaTimeoutMs : env.operationBudgetMs);
    let response: ResponseData;
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    const stopped = new Promise<never>((_resolve,reject) => {
      timer = setTimeout(() => { controller.abort(); reject(new AppError(mutation ? 'SubmissionUnknown' : 'RequestTimeout')); },timeout);
    });
    const finish = () => clearTimeout(timer);
    try {
      // The runtime supports throwForThrottlingEarly, which is absent from its declaration.
      const requestOptions = { url, timeout, redirect: 'manual' as const, skipThrowForStatus: true,
        throwForThrottlingEarly: false, size: env.maxDownloadBytes, ...options, signal:controller.signal };
      response = await Promise.race([z.request(requestOptions),stopped]) as unknown as ResponseData;
      response.finish = finish;
      if (!options.raw) finish();
    } catch (error) {
      finish();
      if (publicSchema) {
        const code = controller.signal.aborted ? 'ETIMEDOUT' : (error as { code?: string })?.code ?? 'ETIMEDOUT';
        throw Object.assign(new AppError('RequestFailed'), { code });
      }
      throw new AppError(mutation ? 'SubmissionUnknown' : controller.signal.aborted ? 'RequestTimeout' : 'RequestFailed');
    }
    if (response.status < 200 || response.status >= 300) {
      finish();
      response.body?.destroy();
      if (!mutation && response.status === 429 && !publicSchema && !options.paidSearch && z.errors) {
        const retry = Number(response.getHeader?.('retry-after'));
        throw new z.errors.ThrottledError('The service is temporarily rate limited.', Number.isFinite(retry) && retry > 0 ? Math.min(retry, 300) : 60);
      }
      throw errorForStatus(response.status, mutation && (response.status >= 500 || response.status === 408) ? 'SubmissionUnknown' : 'RequestFailed');
    }
    if (!mutation) {
      try { remaining(); } catch(error) { finish(); response.body?.destroy(); throw error; }
    }
    return response;
  };
  const json = async (url: string, options: Record<string, unknown>, success?: number, mutation = false) => {
    const response = await request(url, options, mutation);
    let body: unknown = response.data;
    if (body === undefined || typeof body === 'string') {
      try { body = JSON.parse(typeof body === 'string' ? body : response.content ?? ''); } catch { throw new AppError(mutation ? 'SubmissionUnknown' : 'InvalidResponse'); }
    }
    if (!isRecord(body) && !Array.isArray(body)) throw new AppError(mutation ? 'SubmissionUnknown' : 'InvalidResponse');
    if (isRecord(body)) {
      const code = body.code ?? body.error_code ?? body.status_code;
      if (success !== undefined ? Number(code) !== success : code !== undefined && ![0,200].includes(Number(code))) {
        if (Number(code) === 400) {
          const message = body.data ?? body.msg ?? body.message;
          if (typeof message === 'string' && /^Package has expired\s*!$/iu.test(message.trim())) throw new AppError('SubscriptionExpired',400);
          if (message === 'Your API key has reached its usage limit and is no longer valid.') throw new AppError('UsageLimitExceeded',400);
        }
        throw errorForStatus(code, mutation ? 'SubmissionUnknown' : 'InvalidResponse');
      }
    }
    return body;
  };
  const post = (path: string, fields: Form) => json(`${env.apiOrigin}/api/web-scraper-api/${path}`, {
    method: 'POST', headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', sign: credential('web') },
    body: new URLSearchParams(Object.entries({ ...fields, api_source: 'sdk', source_platform: 'zapier' }).map(([key,value]) => [key, String(value)])).toString(),
  }, 200);
  return {
    remaining,
    async serpAuth() { return json(`${env.apiOrigin}/mcp/serp/history?page=1&page_size=1`, { method:'GET', headers: { Accept: 'application/json', Authorization: `Bearer ${credential('serp')}` } }, 0); },
    async webAuth() { return post('tasks-list', { page:1, size:1 }); },
    async publicJson(url: string) {
      const parsed = new URL(url);
      if (parsed.origin !== env.apiOrigin || parsed.username || parsed.password || !['/serp/playground/schema','/web-scraper/sdk/operations','/web-scraper/schema/operations','/web-scraper/schema/parameters'].includes(parsed.pathname)) throw new AppError('InvalidParameters');
      const response = await request(url, { method:'GET', headers: { Accept:'application/json' } }, false, true);
      if (response.data === undefined) throw new AppError('InvalidResponse');
      return response.data;
    },
    async serp(fields: Form) { return json(`${env.scraperOrigin}${env.serpPath}`, {
      paidSearch:true,
      method: 'POST', headers: { Accept:'application/json', 'Content-Type':'application/x-www-form-urlencoded', Authorization:`Bearer ${credential('serp')}`, platform:'zapier', 'api-source':'sdk' },
      body: new URLSearchParams(Object.entries(fields).map(([key,value]) => [key,String(value)])).toString(),
    }); },
    async submit(fields: Form) { return json(`${env.scraperOrigin}/builder`, {
      method:'POST', headers:{ Accept:'application/json', 'Content-Type':'application/x-www-form-urlencoded', Authorization:`Bearer ${credential('web')}` },
      body: new URLSearchParams(Object.entries({ ...fields, api_source:'sdk', source_platform:'zapier' }).map(([key,value]) => [key,String(value)])).toString(),
    }, 200, true); },
    async status(taskId: string) { return post('tasks-status', { tasks_ids:safeTaskId(taskId) }); },
    async downloadUrl(taskId: string) {
      const response = await post('tasks-download', { tasks_id:safeTaskId(taskId), type:'json' });
      if (!isRecord(response) || !isRecord(response.data) || response.data.tasks_ids !== taskId || typeof response.data.download !== 'string') throw new AppError('InvalidResponse');
      let url: URL;
      try { url = new URL(response.data.download); } catch { throw new AppError('InvalidResponse'); }
      const keys = [...url.searchParams.keys()];
      if (url.origin !== env.scraperOrigin || url.pathname !== '/download' || url.username || url.password || url.hash
        || new Set(keys).size !== keys.length || keys.some(key => !['api_key','task_id','type'].includes(key))
        || url.searchParams.get('task_id') !== taskId || url.searchParams.get('type') !== 'json') throw new AppError('InvalidResponse');
      return url.toString();
    },
    async download(url: string) {
      const parsed = new URL(url);
      if (parsed.origin !== env.scraperOrigin || parsed.pathname !== '/download' || parsed.username || parsed.password) throw new AppError('InvalidResponse');
      const response = await request(url, { method:'GET', raw:true, headers:{ Accept:'application/json' } });
      const length = Number(response.getHeader?.('content-length'));
      if (Number.isFinite(length) && length > env.maxDownloadBytes) { response.finish?.(); response.body?.destroy(); throw new AppError('ResultTooLarge'); }
      if (!response.body) { response.finish?.(); throw new AppError('InvalidResponse'); }
      const chunks: Buffer[] = [];
      let size = 0;
      const timer = setTimeout(() => response.body?.destroy(new AppError('RequestTimeout')), remaining());
      try {
        for await (const chunk of response.body) {
          remaining();
          const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          size += buffer.length;
          if (size > env.maxDownloadBytes) throw new AppError('ResultTooLarge');
          chunks.push(buffer);
        }
        return Buffer.concat(chunks);
      } catch(error) { throw error instanceof AppError ? error : new AppError((error as {name?:string})?.name === 'AbortError' || now() >= deadline ? 'RequestTimeout' : 'RequestFailed'); }
      finally { clearTimeout(timer); response.finish?.(); response.body.destroy(); }
    },
  };
}
export type Client = ReturnType<typeof createClient>;
