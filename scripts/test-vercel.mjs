import '../vercel-chat/test.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {iconFiles} from './client.mjs';

// Also exercise the actual Vercel bundle, where public assets are served separately.
if(process.argv[2]){
 const directory=process.argv[2];
 const {default:engine}=await import('../'+directory+'/server/engine.mjs');
 const response=await engine.fetch(new Request('https://devchat.test/api/config'),{DB:{},DEVCHAT_AUTH_PEPPER:crypto.randomUUID()});
 assert.equal(response.status,200);
 assert.equal((await response.json()).accountsReady,true);
 for(const name of iconFiles)assert.deepEqual(readFileSync(directory+'/public/'+name),readFileSync('worker/icons/'+name));
 console.log('PASS: Vercel production bundle API configuration and public icon assets.');
}
