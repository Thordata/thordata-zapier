import type { Bundle,ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import { AppError } from '../http/errors.js';
import { buildSerpParameters } from '../serp/parameters.js';
import { normalizeSearchResult } from '../serp/results.js';
import { context,inputFields,type Snapshots } from './context.js';
import { boundedInteger } from './shared.js';

export function createRunSearch(env: EnvironmentConfig,snapshots: Snapshots) {
  return { key:'run_search',noun:'Search',display:{label:'Run Search',description:'Runs a search query and returns structured results.'},
    operation:{
      inputFields:[
        {key:'engine',label:'Search Engine',type:'string',required:true,default:'google',altersDynamicFields:true,
          choices:{perform:async (z: ZObject,bundle: Bundle) => ({results:(await context(z,bundle,env,snapshots).schema.serp()).engines.map(engine=>({id:engine.key,label:engine.name}))})}},
        async (z: ZObject,bundle: Bundle) => {
          const key = bundle.inputData.engine;
          if (typeof key !== 'string' || key.includes('{{')) return [];
          const engine = (await context(z,bundle,env,snapshots).schema.serp()).engines.find(engine=>engine.key===key);
          if (!engine) throw new AppError('OperationUnavailable');
          return inputFields(engine.fields,['engine','extra_parameters','max_results'],bundle.inputData);
        },
        {key:'extra_parameters',label:'Extra Parameters',type:'json',required:false,helpText:'Optional JSON object for advanced or dynamically mapped parameters. Request controls cannot be changed.'},
        {key:'max_results',label:'Maximum Results',type:'integer',default:'10',helpText:'Return between 1 and 100 common result rows. This does not change upstream billing.'},
      ],
      async perform(z: ZObject,bundle: Bundle) {
        const limit = boundedInteger(bundle.inputData.max_results,10,100);
        const {client,schema} = context(z,bundle,env,snapshots);
        const engine = (await schema.serp()).engines.find(engine=>engine.key===(bundle.inputData.engine ?? 'google'));
        if (!engine) throw new AppError('OperationUnavailable');
        const parameters = buildSerpParameters(engine,bundle.inputData,bundle.inputData.extra_parameters);
        const response = await client.serp(parameters);
        const result = normalizeSearchResult(response,engine.key,parameters[engine.queryField],limit,env.maxInlineBytes,[bundle.authData.serp_api_key,bundle.authData.web_data_api_token].filter(Boolean));
        client.remaining();
        return result;
      },
      sample:{engine:'google',query:'workflow automation',status:'completed',returned_count:1,truncated:false,records:[{position:1,title:'Example',url:'https://example.com',snippet:'Example result'}],raw_result_json:'{"organic":[]}'},
      outputFields:[{key:'engine',type:'string',label:'Engine'},{key:'query',type:'string',label:'Query'},{key:'task_id',type:'string',label:'Task ID'},
        {key:'status',type:'string',label:'Status'},{key:'returned_count',type:'integer',label:'Returned Count'},{key:'truncated',type:'boolean',label:'Truncated'},
        {key:'records',label:'Results',list:true,children:[{key:'position',type:'integer',label:'Position'},{key:'title',type:'string',label:'Title'},{key:'url',type:'string',label:'URL'},{key:'snippet',type:'string',label:'Snippet'}]},
        {key:'raw_result_json',type:'string',label:'Raw Result JSON'}],
    },
  };
}
