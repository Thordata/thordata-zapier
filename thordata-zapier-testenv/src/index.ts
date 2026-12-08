import { createApp } from '../../src/app.js';
import { environment } from './environment.js';
import serp from '../schemas/serp.json' with { type:'json' };
import web from '../schemas/web-scraper.json' with { type:'json' };
import manifest from '../package.json' with { type:'json' };
export default createApp(environment,{serp,web},manifest.version);
