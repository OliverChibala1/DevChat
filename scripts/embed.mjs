import {readFileSync,writeFileSync} from 'node:fs';
import {iconFiles,files,read} from './client.mjs';
files.ICONS=Object.fromEntries(iconFiles.map(file=>['/'+file,readFileSync('worker/icons/'+file).toString('base64')]));
const assets=Object.entries(files).map(([name,value])=>'const '+name+'='+JSON.stringify(value)+';').join('\n');
writeFileSync('dist/server/index.js',[assets,...['schema','auth','phone','release','large-media','media','collaboration','community','index'].map(f=>read(f+'.js'))].join('\n'));
