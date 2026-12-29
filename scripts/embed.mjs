import {readFileSync,writeFileSync} from 'node:fs';
const files={PAGE:'page.html',APP:'app.js',CSS:'style.css',MANIFEST:'manifest.webmanifest',SW:'sw.js'};
let source='';
for(const [name,path] of Object.entries(files))source+='const '+name+'='+JSON.stringify(readFileSync('worker/'+path,'utf8')+(name==='APP'?'\n'+readFileSync('worker/vault-crypto.js','utf8').replace(/^export /gm,'')+'\n'+readFileSync('worker/enhancements.js','utf8'):''))+';\n';
for(const size of [192,512])source+='const ICON'+size+'='+JSON.stringify(readFileSync('worker/icons/icon-'+size+'.png').toString('base64'))+';\n';
writeFileSync('dist/server/index.js',source+readFileSync('worker/auth.js','utf8')+'\n'+readFileSync('worker/release.js','utf8')+'\n'+readFileSync('worker/index.js','utf8'));
