// All accounts/messages live in memory. A real store is opt-in and only test-created keys are removed.
import {runInNewContext} from 'node:vm';
import assert from 'node:assert/strict';
import {createClient} from '@libsql/client';
import {database} from './database.mjs';
import {privateStore} from './private-store.mjs';
import {readFileSync,readdirSync} from 'node:fs';
import worker from '../dist/server/index.js';
const client=createClient({url:':memory:'});
for(const n of readdirSync(new URL('../drizzle/',import.meta.url)).filter(n=>n.endsWith('.sql')).sort()){
 await client.executeMultiple(readFileSync(new URL('../drizzle/'+n,import.meta.url),'utf8'));
}
const usingReal=process.argv.includes('--private-canary'),objects=new Map(),created=new Set();
if(usingReal)assert.ok(process.env.BLOB_READ_WRITE_TOKEN,'Missing private Blob binding');
const store=usingReal?privateStore(process.env.BLOB_READ_WRITE_TOKEN):{
 async put(k,b){assert.ok(!objects.has(k));objects.set(k,b)},
 async read(k,start,end){return new Response(objects.get(k).slice(start,end+1)).body},
 async remove(keys){keys.forEach(k=>objects.delete(k))}
};
const env={DB:database(client),DEVCHAT_AUTH_PEPPER:crypto.randomUUID(),CHAT_BLOBS:{...store,
 async put(k,b){assert.match(k,/^chat-v1\/[a-f0-9-]{36}\/[01]$/);await store.put(k,b);created.add(k)}
}};
const origin='https://devchat.test',cookies={};
async function call(u,path,b,expected=200,type='application/json',headers={}){
 const req=new Request(origin+'/api/'+path,{method:b?'POST':'GET',headers:{origin,cookie:cookies[u]||'','content-type':type,...headers},body:b instanceof Uint8Array?b:JSON.stringify(b)});
 const r=await worker.fetch(req,env);
 if(r.status!==expected)throw Error(path.split('?')[0]+' expected '+expected+' received '+r.status+' '+(await r.text()).slice(0,160));
 if(r.headers.has('set-cookie'))cookies[u]=r.headers.get('set-cookie').split(';')[0];
 return r;
}
try{
 const config=await (await call('guest','config')).json(),part=config.partBytes;
 assert.equal(config.maxVoiceDurationMs,720000);assert.equal(config.maxFileBytes,5242880);
 for(const handle of ['alex','boz','cam'])await call(handle,'register',{handle,name:handle,email:handle+'@test.invalid',password:crypto.randomUUID()});
 const pic=usingReal?readFileSync(process.argv[3]):Buffer.alloc(config.maxFileBytes,133);
 if(!usingReal)pic[part]=111;
 const path='/api/send-file?peer=boz&client_id=photo-large-01&name=large.png';
 const selectedPhoto=new File([pic],'large.png',{type:'image/png'});
 const dialog={open:false,addEventListener(){}};
 let original,secondStep,progress;
 const {transfer,prepareFile}=runInNewContext(readFileSync(new URL('../worker/transfers.js',import.meta.url),'utf8')+
   '\ntransferPart=sendPart;({transfer,prepareFile})',{
   features:config,authEpoch:1,selected:{handle:'boz'},fileSending:false,
   options:{lowData:false},MAX_FILE_BYTES:config.maxFileBytes,$:()=>dialog,previewFile:file=>{original=file},
   sendPart:async (url,data,report)=>{
     const route=url.slice('/api/'.length),bytes=new Uint8Array(await data.arrayBuffer());
     assert.ok(bytes.length<=part);report('100%');
     if(url.includes('part=last')){
       secondStep=route;
       await call('cam',route,bytes,400,data.type);
       await call('alex',route.replace('peer=boz','peer=cam'),bytes,400,data.type);
     }
     const response=await (await call('alex',route,bytes,200,data.type)).json();
     if(response.ticket)assert.equal((await (await call('boz','thread?peer=alex')).json()).messages.length,0);
     return response;
   }
 });
 await prepareFile(selectedPhoto);
 assert.equal(original,selectedPhoto);
 const {id}=await transfer(path,original,value=>{progress=value});
 assert.equal(progress,'100%');
 assert.equal((await (await call('alex',secondStep,pic.subarray(part),200,'image/png')).json()).id,id);
 const file='attachment/direct/'+id;
 await call('cam',file,undefined,404);await call('guest',file,undefined,401);
 assert.ok(Buffer.from(await (await call('boz',file)).arrayBuffer()).equals(pic));
 console.log('PASS: large photo delivered intact, bytes',pic.length,'private access, replay and upload ownership.');
 const note=usingReal?readFileSync(process.argv[4]):Buffer.alloc(1800000,9);
 if(!usingReal)note.write('OggS');
 const group=(await (await call('alex','groups',{name:'Studio',members:['boz']})).json()).peer.handle;
 let fileBytes=0;
 if(!usingReal){
   const data=Buffer.alloc(5*1024*1024,0x7a);
   data.write('PK\x03\x04');
   const route='send-file?peer='+group+'&client_id=archive-test-01&name=source.zip&total='+data.length;
   const first=await (await call('alex',route+'&part=first',data.subarray(0,part),200,'application/zip')).json();
   const done=await (await call('alex',route+'&part=last&ticket='+first.ticket,data.subarray(part),200,'application/zip')).json();
   const path='attachment/group/'+done.id;
   assert.ok(Buffer.from(await (await call('boz',path)).arrayBuffer()).equals(data));
   await call('cam',path,undefined,404);
   fileBytes=data.length;
   console.log('PASS: group file, full 5 MiB with application/zip, download integrity and non-member denial.');
 }
 const voice='send-voice?peer='+group+'&client_id=voice-large-01&duration_ms=';
 await call('alex',voice+'721000',note,400,'audio/ogg');
 const v=await (await call('alex',voice+'720000',note,200,'audio/ogg')).json();
 const audio='audio/group/'+v.id;
 assert.ok(Buffer.from(await (await call('boz',audio)).arrayBuffer()).equals(note));
 const partial=await call('boz',audio,undefined,206,'audio/ogg',{range:'bytes=157-200'});
 assert.ok(Buffer.from(await partial.arrayBuffer()).equals(note.subarray(157,201)));
 await call('alex','team',{peer:group,action:'remove',handle:'boz'});
 await call('boz',audio,undefined,404);
 const q=await (await call('alex','media-usage')).json();
 assert.equal(q.large.used,pic.length+note.length+fileBytes);
 assert.equal((await client.execute('SELECT COUNT(*) AS n FROM free_media')).rows[0].n,0);
 await call('alex','send-file?peer=boz&client_id=file-too-large',Buffer.alloc(config.maxFileBytes+1),413,'application/zip');
 console.log('PASS: 12-minute voice, bytes',note.length,'seeking, membership revocation, size limits and quotas.');
}finally{
 if(created.size)await store.remove([...created]);
 client.close();
}
