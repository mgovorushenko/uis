import {build} from '../dashboards/node_modules/esbuild/lib/main.js';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('.',import.meta.url));
await build({absWorkingDir:root,entryPoints:['main.jsx'],outdir:'app',bundle:true,format:'esm',jsx:'automatic',nodePaths:[root+'../dashboards/node_modules'],minify:true,legalComments:"linked",define:{global:'globalThis','process.env.NODE_ENV':'"production"'},loader:{'.woff':'file','.woff2':'file','.ttf':'file','.eot':'file','.svg':'file','.png':'file'},assetNames:'assets/[name]-[hash]'});
