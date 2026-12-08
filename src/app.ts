import { version as platformVersion } from 'zapier-platform-core';
import type { EnvironmentConfig } from './config/types.js';
import type { Snapshots } from './creates/context.js';
import { createAuthentication } from './authentication.js';
import { createRunSearch } from './creates/run-search.js';
import { createStartDataTask } from './creates/start-data-task.js';
import { createGetTaskStatus } from './creates/get-task-status.js';
import { createGetTaskResults } from './creates/get-task-results.js';
import { createTaskFile } from './hydrators/task-file.js';
import { boundary,wrapCallbacks } from './creates/shared.js';

export function createApp(env: EnvironmentConfig,snapshots: Snapshots,version: string) {
  const taskFile = boundary(createTaskFile(env));
  const auth = createAuthentication(env);
  const creates = {
    run_search:wrapCallbacks(createRunSearch(env,snapshots)),
    start_data_task:wrapCallbacks(createStartDataTask(env,snapshots)),
    get_task_status:wrapCallbacks(createGetTaskStatus(env)),
    get_task_results:wrapCallbacks(createGetTaskResults(env,taskFile)),
  };
  return {version,platformVersion,authentication:{...auth,test:boundary(auth.test)},creates,hydrators:{taskFile},
    flags:{throwForThrottlingEarly:false,cleanInputData:false},
  };
}
