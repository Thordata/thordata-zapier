import type { Bundle, ZObject } from 'zapier-platform-core';
import type { EnvironmentConfig } from './config/types.js';
import { createClient } from './http/request.js';
import { AppError, isRecord } from './http/errors.js';

export function createAuthentication(env: EnvironmentConfig) {
  return {
    type: 'custom' as const,
    fields: [
      { key:'serp_api_key', label:'SERP API Key', type:'password' as const, required:false, helpText:'Find your SERP key in the [Thordata console](https://dashboard.thordata.com). Required for Run Search.' },
      { key:'web_data_api_token', label:'Web Data API Token', type:'password' as const, required:false, helpText:'Find your API token in the [Thordata console](https://dashboard.thordata.com). Required for data task actions.' },
      { key:'connection_name', label:'Connection Name', type:'string' as const, required:true, isNoSecret:true, helpText:'Enter a recognizable name for your [Thordata account](https://dashboard.thordata.com). Do not include any credentials.' },
    ],
    connectionLabel:'{{connection_name}}',
    async test(z: ZObject, bundle: Bundle) {
      const { authData:auth } = bundle;
      const serp = Boolean(auth.serp_api_key?.trim());
      const web = Boolean(auth.web_data_api_token?.trim());
      if (!serp && !web) throw new AppError('MissingCredential');
      const label = auth.connection_name?.trim();
      if (!label || label.length > 100 || [auth.serp_api_key,auth.web_data_api_token].some(value => value && (value !== value.trim() || /\s/u.test(value) || label.includes(value)))) throw new AppError('InvalidParameters');
      const client = createClient(z, auth, env);
      for (const result of [serp ? await client.serpAuth() : null, web ? await client.webAuth() : null]) {
        if (result !== null && (!isRecord(result) || !isRecord(result.data) || !Array.isArray(result.data.list))) throw new AppError('InvalidResponse');
      }
      return { connection_name:label, serp_verified:serp, web_verified:web };
    },
  };
}
