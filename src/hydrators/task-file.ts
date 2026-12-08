import type { Bundle,ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import { createClient,safeTaskId } from '../http/request.js';
import { AppError } from '../http/errors.js';
import { parseTaskRecords } from '../web-scraper/results.js';
import { redact } from '../http/redaction.js';

export function createTaskFile(env: EnvironmentConfig) {
  return async function taskFile(z: ZObject,bundle: Bundle) {
    const taskId = safeTaskId(bundle.inputData.task_id);
    const client = createClient(z,bundle.authData,env);
    const url = await client.downloadUrl(taskId);
    const file = await client.download(url);
    const secrets = [bundle.authData.serp_api_key,bundle.authData.web_data_api_token,new URL(url).searchParams.get('api_key') ?? ''].filter(Boolean);
    const records = parseTaskRecords(file.toString('utf8'));
    const safeFile = Buffer.from(JSON.stringify(redact(records,secrets)),'utf8');
    if (safeFile.length > env.maxDownloadBytes) throw new AppError('ResultTooLarge');
    const budget = client.remaining();
    let timer: ReturnType<typeof setTimeout>;
    try {
      return await Promise.race([z.stashFile(safeFile,safeFile.length,`${taskId}.json`,'application/json'),
        new Promise<never>((_resolve,reject)=>{timer=setTimeout(()=>reject(new AppError('RequestTimeout')),budget);})]);
    } finally { clearTimeout(timer!); }
  };
}
