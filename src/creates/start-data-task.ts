import type { Bundle,ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import { AppError,isRecord } from '../http/errors.js';
import { safeTaskId } from '../http/request.js';
import { buildWebParameters } from '../web-scraper/parameters.js';
import { context,inputFields,type Snapshots } from './context.js';
const controls=new Set(['operation','parameters','include_errors','file_name']);
function webInputKey(key:string):string{
  return controls.has(key)||key.startsWith('web_input__')?`web_input__${Buffer.from(key).toString('hex')}`:key;
}

export function createStartDataTask(env: EnvironmentConfig,snapshots: Snapshots) {
  return {key:'start_data_task',noun:'Task',display:{label:'Start Data Task',description:'Starts a Thordata data task and returns its task ID immediately.'},
    operation:{
      inputFields:[
        {key:'operation',label:'Data Operation',type:'string',required:true,altersDynamicFields:true,
          choices:{perform:async (z: ZObject,bundle: Bundle)=>({results:(await context(z,bundle,env,snapshots).schema.operations()).map(operation=>({id:operation.id,label:operation.name}))})}},
        async (z: ZObject,bundle: Bundle)=> {
          const operation = bundle.inputData.operation;
          if (typeof operation !== 'string' || operation.includes('{{')) return [];
          const schema = await context(z,bundle,env,snapshots).schema.web(operation);
          return inputFields(schema.fields,[],bundle.inputData).map(field=>({...field,key:webInputKey(field.key)}));
        },
        {key:'parameters',label:'Parameters JSON',type:'json',required:false,helpText:'Optional JSON parameter object for dynamically selected operations. Values override mapped task fields.'},
        {key:'include_errors',label:'Include Error Records',type:'boolean',default:'true'},
        {key:'file_name',label:'File Name',type:'string',default:'{{TasksID}}',helpText:'Optional task file label. The default uses the task identifier.'},
      ],
      async perform(z: ZObject,bundle: Bundle) {
        const include = bundle.inputData.include_errors ?? true;
        if (![true,false,'true','false'].includes(include as boolean|string)) throw new AppError('InvalidParameters');
        const operation = bundle.inputData.operation;
        const fileName = bundle.inputData.file_name ?? '{{TasksID}}';
        if (typeof operation !== 'string' || typeof fileName !== 'string' || !fileName.trim() || fileName.length > 200) throw new AppError('InvalidParameters');
        const {client,schema} = context(z,bundle,env,snapshots);
        const product = await schema.web(operation);
        const mapped = Object.fromEntries(product.fields.filter(field => Object.hasOwn(bundle.inputData,webInputKey(field.key))).map(field=>[field.key,bundle.inputData[webInputKey(field.key)]]));
        let extra: unknown = bundle.inputData.parameters ?? {};
        if (typeof extra === 'string') { try {extra = JSON.parse(extra);} catch {throw new AppError('InvalidParameters');} }
        if (!isRecord(extra) || Object.keys(extra).some(key=>['__proto__','prototype','constructor'].includes(key))) throw new AppError('InvalidParameters');
        const parameters = buildWebParameters(product,{...mapped,...extra});
        const response = await client.submit({spider_name:product.host,spider_id:operation,spider_parameters:JSON.stringify([parameters]),spider_errors:String(include),file_name:fileName});
        if (!isRecord(response) || !isRecord(response.data)) throw new AppError('SubmissionUnknown');
        let taskId: string;
        try {taskId = safeTaskId(response.data.task_id);} catch {throw new AppError('SubmissionUnknown');}
        if ([bundle.authData.serp_api_key,bundle.authData.web_data_api_token].some(secret=>secret && taskId.includes(secret))) throw new AppError('SubmissionUnknown');
        return {task_id:taskId,operation,status:'submitted'};
      },
      sample:{task_id:'sample-task',operation:'linkedin_company_information_by-url',status:'submitted'},
      outputFields:[{key:'task_id',label:'Task ID',type:'string'},{key:'operation',label:'Operation',type:'string'},{key:'status',label:'Status',type:'string'}],
    },
  };
}
