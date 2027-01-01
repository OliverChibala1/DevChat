import {readFileSync,writeFileSync} from 'node:fs';
import {files,read} from './client.mjs';
for(const size of [192,512])files['ICON'+size]=readFileSync('worker/icons/icon-'+size+'.png').toString('base64');
const assets=Object.entries(files).map(([name,value])=>'const '+name+'='+JSON.stringify(value)+';').join('\n');
writeFileSync('dist/server/index.js',[assets,...['schema','auth','phone','release','media','collaboration','community','index'].map(f=>read(f+'.js'))].join('\n'));
