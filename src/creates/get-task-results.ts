import type { Bundle, ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import { createClient,safeTaskId } from '../http/request.js';
import { AppError } from '../http/errors.js';
import { parseTaskResults } from '../web-scraper/results.js';
import { readStatus } from './get-task-status.js';
import { boundedInteger,taskIdField } from './shared.js';

export function createGetTaskResults(env: EnvironmentConfig,taskFile: (z: ZObject,bundle: Bundle) => unknown) {
  return { key:'get_task_results',noun:'Result',display:{label:'Get Task Results',description:'Retrieves a completed data task as a bounded preview and a JSON file.'},
    operation:{
      inputFields:[taskIdField,
        {key:'output_mode',label:'Output Mode',choices:{preview_and_file:'Preview and File',file:'File Only'},default:'preview_and_file',type:'string'},
        {key:'max_records',label:'Maximum Preview Records',type:'integer',default:'100',helpText:'Return between 1 and 100 inline records. Complete files are limited to 10 MiB.'}],
      async perform(z: ZObject,bundle: Bundle) {
        const taskId = safeTaskId(bundle.inputData.task_id);
        const limit = boundedInteger(bundle.inputData.max_records,100,100);
        const mode = bundle.inputData.output_mode ?? 'preview_and_file';
        if (!['preview_and_file','file'].includes(String(mode))) throw new AppError('InvalidParameters');
        const client = createClient(z,bundle.authData,env);
        const state = await readStatus(client,taskId);
        if (state.status === 'running') throw new AppError('TaskNotReady');
        if (state.status === 'failed') throw new AppError('TaskFailed');
        const url = await client.downloadUrl(taskId);
        const result_file = z.dehydrateFile(taskFile,{task_id:taskId});
        const base = { task_id:taskId,status:'ready',preview_status:'not_requested',returned_count:0,truncated:false,records:[],records_json:'[]',result_file };
        if (mode === 'file') return base;
        let content: Buffer;
        try { content = await client.download(url); }
        catch(error) {
          if (error instanceof AppError && error.code === 'ResultTooLarge') return {...base,preview_status:'too_large',truncated:true};
          throw error;
        }
        const secrets = [bundle.authData.serp_api_key,bundle.authData.web_data_api_token,new URL(url).searchParams.get('api_key') ?? ''].filter(Boolean);
        const result = {...base,...parseTaskResults(content.toString('utf8'),limit,env.maxInlineBytes,secrets),preview_status:'available'};
        client.remaining();
        return result;
      },
      sample:{task_id:'sample-task',status:'completed',preview_status:'available',record_count:1,error_record_count:0,returned_count:1,truncated:false,records:[{name:'Example Company'}],records_json:'[{"name":"Example Company"}]'},
      outputFields:[{key:'task_id',label:'Task ID',type:'string'},{key:'status',label:'Status',type:'string'},{key:'preview_status',label:'Preview Status',type:'string'},
        {key:'record_count',label:'Total Record Count',type:'integer'},{key:'error_record_count',label:'Error Record Count',type:'integer'},{key:'returned_count',label:'Returned Count',type:'integer'},
        {key:'truncated',label:'Preview Truncated',type:'boolean'},{key:'records_json',label:'Records JSON',type:'string'},{key:'result_file',label:'JSON Result File',type:'file'}],
    },
  };
}
