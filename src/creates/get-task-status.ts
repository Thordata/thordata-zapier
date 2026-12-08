import type { Bundle, ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from '../config/types.js';
import { createClient, safeTaskId, type Client } from '../http/request.js';
import { AppError,isRecord } from '../http/errors.js';
import { taskIdField } from './shared.js';

export async function readStatus(client: Client, taskId: string) {
  const response = await client.status(taskId);
  if (!isRecord(response) || !Array.isArray(response.data)) throw new AppError('InvalidResponse');
  const rows = response.data.filter(row => isRecord(row) && row.task_id === taskId);
  if (rows.length !== 1 || !isRecord(rows[0])) throw new AppError('InvalidResponse');
  const states: Record<string,string> = {Running:'running',Ready:'ready',Failed:'failed'};
  const wire = rows[0].status;
  if (typeof wire !== 'string' || !Object.hasOwn(states,wire)) throw new AppError('InvalidResponse');
  return {task_id:taskId,status:states[wire],is_ready:wire === 'Ready'};
}
export function createGetTaskStatus(env: EnvironmentConfig) {
  return { key:'get_task_status',noun:'Task',display:{label:'Get Task Status',description:'Checks the current state of an existing Thordata data task.'},
    operation:{ inputFields:[taskIdField],
      async perform(z: ZObject,bundle: Bundle) { return readStatus(createClient(z,bundle.authData,env),safeTaskId(bundle.inputData.task_id)); },
      sample:{task_id:'sample-task',status:'ready',is_ready:true},
      outputFields:[{key:'task_id',label:'Task ID',type:'string'},{key:'status',label:'Status',type:'string'},{key:'is_ready',label:'Is Ready',type:'boolean'}],
    },
  };
}
