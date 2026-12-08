import type { ZObject } from 'zapier-platform-core';
import { AppError,type ErrorCode } from '../http/errors.js';

export function boundedInteger(value: unknown, fallback: number, maximum: number): number {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = typeof value === 'number' || typeof value === 'string' ? Number(value) : NaN;
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > maximum) throw new AppError('InvalidParameters');
  return parsed;
}
export function boundary<T extends unknown[]>(fn: (z: ZObject, ...args: T) => Promise<unknown>) {
  return async (z: ZObject, ...args: T) => {
    try { return await fn(z,...args); }
    catch(error) {
      if (z.errors) {
        if (error instanceof z.errors.ThrottledError) throw error;
        const code = (error as {code?:string})?.code;
        const known = ['SchemaUnavailable','OperationUnavailable','InvalidParameters'].includes(code ?? '');
        const safe = error instanceof AppError ? error : new AppError(known ? code as ErrorCode : 'RequestFailed');
        throw new z.errors.Error(safe.message,safe.code,safe.status);
      }
      throw error;
    }
  };
}
export function wrapCallbacks<T>(value: T): T {
  if (typeof value === 'function') return boundary(value as (z:ZObject,...args:unknown[])=>Promise<unknown>) as T;
  if (Array.isArray(value)) return value.map(wrapCallbacks) as T;
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,wrapCallbacks(item)])) as T;
  return value;
}
export const taskIdField = { key:'task_id',label:'Task ID',type:'string' as const,required:true,helpText:'Map the Task ID returned by Start Data Task.' };
