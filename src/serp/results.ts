import { AppError, isRecord } from '../http/errors.js';
import { redact } from '../http/redaction.js';

export function normalizeSearchResult(payload: unknown, engine: string, query: unknown, limit: number, maxBytes: number, secrets: string[]) {
  let result = payload;
  let taskId = isRecord(payload) && typeof payload.task_id === 'string' ? payload.task_id : undefined;
  if (isRecord(payload) && Number(payload.code) === 200 && isRecord(payload.data)) {
    taskId = typeof payload.data.task_id === 'string' ? payload.data.task_id : taskId;
    result = payload.data.result ?? payload.data;
  }
  if (typeof result === 'string') { try { result = JSON.parse(result); } catch { throw new AppError('InvalidResponse'); } }
  if (!isRecord(result) && !Array.isArray(result)) throw new AppError('InvalidResponse');
  const safe = redact(result, secrets);
  const rows = Array.isArray(safe) ? safe : isRecord(safe) ?
    ['organic','organic_results','news','news_results','images','images_results','shopping','shopping_results','local_results','videos','video_results','jobs_results'].map(key => safe[key]).find(Array.isArray) ?? [] : [];
  const records = (rows as unknown[]).filter(isRecord).slice(0,limit).map((row,index) => ({
    position: typeof row.position === 'number' ? row.position : index + 1,
    ...(typeof row.title === 'string' ? {title:row.title} : {}),
    ...(typeof (row.link ?? row.url) === 'string' ? {url:row.link ?? row.url} : {}),
    ...(typeof (row.snippet ?? row.description) === 'string' ? {snippet:row.snippet ?? row.description} : {}),
  }));
  const output = {
    engine, query:redact(query,secrets) ?? null,
    ...(taskId && /^[\w-]{1,200}$/u.test(taskId) && !secrets.some(secret => secret && taskId!.includes(secret)) ? {task_id:taskId} : {}),
    status:'completed', returned_count:records.length, truncated:(rows as unknown[]).length > records.length,
    records, raw_result_json:JSON.stringify(safe),
  };
  if (Buffer.byteLength(JSON.stringify(output)) > maxBytes) throw new AppError('ResultTooLarge');
  return output;
}
