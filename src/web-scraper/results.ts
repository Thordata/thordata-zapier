import { AppError, errorForStatus, isRecord } from '../http/errors.js';
import { redact } from '../http/redaction.js';

export function parseTaskRecords(text: string): Record<string,unknown>[] {
  let data: unknown;
  try { data = JSON.parse(text); }
  catch {
    try { data = text.split(/\r?\n/u).filter(line => line.trim()).map(line => JSON.parse(line)); }
    catch { throw new AppError('InvalidResponse'); }
  }
  if (!text.trim()) throw new AppError('InvalidResponse');
  if (isRecord(data) && 'code' in data && 'data' in data && ('msg' in data || 'message' in data) && ![0,200].includes(Number(data.code))) throw errorForStatus(data.code,'TaskFailed');
  const rows = Array.isArray(data) ? data : isRecord(data) ? [data] : null;
  if (!rows || rows.some(row => !isRecord(row))) throw new AppError('InvalidResponse');
  return rows;
}
export function parseTaskResults(text: string, limit: number, maxBytes: number, secrets: string[]) {
  const rows = parseTaskRecords(text);
  const failed = (row: Record<string,unknown>) => row.success === false ||
    (row.error !== undefined && row.error !== null && row.error !== '' && row.error !== false && row.error !== 0) ||
    (row.error_code !== undefined && row.error_code !== null && row.error_code !== '' && ![0,200].includes(Number(row.error_code)));
  const errors = rows.filter(failed).length;
  if (rows.length && errors === rows.length) throw new AppError('TaskFailed');
  const clean = redact(rows,secrets) as Record<string,unknown>[];
  const meaningful = clean.some(row => !failed(row) && Object.entries(row).some(([key,value]) => !['input','input_url','url','job_url','keyword','success','error','error_code'].includes(key) && value !== null && value !== '' && (typeof value !== 'object' || Object.keys(value as object).length > 0)));
  const output = {status: errors ? 'partial' : meaningful ? 'completed' : 'empty',record_count:rows.length,error_record_count:errors,
    returned_count:0,truncated:false,records:[] as Record<string,unknown>[],records_json:'[]'};
  for (const row of clean.slice(0,limit)) {
    output.records.push(row);
    output.records_json = JSON.stringify(output.records);
    if (Buffer.byteLength(JSON.stringify(output)) > maxBytes - 4096) { output.records.pop(); break; }
  }
  output.records_json = JSON.stringify(output.records);
  output.returned_count = output.records.length;
  output.truncated = clean.length > output.records.length;
  return output;
}
