// Assemble an isolated, repeatable Vercel deployment. Only public files under
// public/ can be downloaded. No database exports, local keys or .env files.
import {mkdirSync, mkdtempSync, writeFileSync, copyFileSync} from 'node:fs';
import {join} from 'node:path';
import {iconFiles,files,read} from './client.mjs';
mkdirSync('.devchat-local',{recursive:true,mode:0o700});
const root=mkdtempSync('.devchat-local/web-');
const dest=join(root,'devchat-oliver');
for(const dir of ['api','server','public'])mkdirSync(join(dest,dir),{recursive:true});
for(const [name,value] of Object.entries({
 'index.html':files.PAGE, 'app.js':files.APP, 'style.css':files.CSS,
 'sw.js':files.SW, 'manifest.webmanifest':files.MANIFEST
}))writeFileSync(join(dest,'public',name),value);
for(const file of iconFiles)copyFileSync('worker/icons/'+file,join(dest,'public',file));
for(const file of ['api/gateway.mjs','vercel.json','package.json','package-lock.json'])copyFileSync('vercel-chat/'+file,join(dest,file));
for(const f of ['database.mjs','handler.mjs','private-store.mjs'])copyFileSync('vercel-chat/'+f,join(dest,'server',f));
const engine=['schema','auth','phone','release','large-media','media','collaboration','community','index'].map(f=>read(f+'.js')).join('\n');
writeFileSync(join(dest,'server/engine.mjs'),engine);
console.log(dest);
