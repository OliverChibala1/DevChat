import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {localRuntime,fixtureWav} from './local-runtime.mjs';
const env=localRuntime(),r2=env.VOICE;
delete env.VOICE;env.DEVCHAT_SITES_AUTH='false';
const origin='https://free-media.test',cookies=new Map();
async function req(user,path,{method='GET',body,headers={}}={}){
 const r=await worker.fetch(new Request(origin+'/api/'+path,{method,headers:{...(user&&cookies.has(user)?{cookie:cookies.get(user)}:{}),...(method==='POST'?{origin,'content-type':'application/json'}:{}),...headers},body}),env);
 if(r.ok&&r.headers.get('set-cookie'))cookies.set(user,r.headers.get('set-cookie').split(';')[0]);return r;
}
const post=(user,path,body)=>req(user,path,{method:'POST',body:JSON.stringify(body)});
const cfg=await (await req(null,'config')).json();assert.equal(cfg.mediaMode,'d1');assert.equal(cfg.maxAudioBytes,524288);assert.equal(cfg.maxVoiceDurationMs,240000);
for(const u of ['alice','bob','eve'])assert.equal((await post(u,'register',{name:u,handle:u,email:u+'@example.test',password:'free-media-fixture-password'})).status,200);
// Simulate adding the migration to an already-existing deployment.
env.sqlite.exec('DROP TABLE free_media;');
assert.equal((await post('alice','send',{peer:'bob',body:'Existing chat',client_id:'existing-chat-01'})).status,200);
env.sqlite.exec(readFileSync('drizzle/0006_free_media.sql','utf8').replaceAll('--> statement-breakpoint',''));
assert.equal((await (await req('bob','thread?peer=alice')).json()).messages[0].body,'Existing chat');
const wav=fixtureWav();for(let j=44;j<wav.length;j++)wav[j]=j%256; // varied PCM fixture, no recording of a person
async function sendVoice(user,peer,id,data=wav,duration=500){
 const r=await req(user,'send-voice?'+new URLSearchParams({peer,client_id:id,duration_ms:String(duration)}),{method:'POST',body:data,headers:{'content-type':'audio/wav'}});
 return {status:r.status,data:await r.json()};
}
const note=await sendVoice('alice','bob','free-voice-01');assert.equal(note.status,200);
const notePath='audio/'+note.data.id;
const audio=await req('bob',notePath);assert.equal(audio.status,200);assert.equal(audio.headers.get('content-type'),'audio/wav');assert.deepEqual(new Uint8Array(await audio.arrayBuffer()),wav);
assert.equal((await req('eve',notePath)).status,404);
assert.equal((await req(null,notePath)).status,401);
for(const [range,a,b] of [['bytes=1-33',1,34],['bytes=2-81',2,82],['bytes=-31',wav.length-31,wav.length],['bytes=100-',100,wav.length]]){
 const r=await req('bob',notePath,{headers:{range}});assert.equal(r.status,206);assert.deepEqual(new Uint8Array(await r.arrayBuffer()),wav.slice(a,b));
}
const head=await req('bob',notePath,{method:'HEAD',headers:{range:'bytes=1-33'}});assert.equal(head.status,206);assert.equal(head.headers.get('content-length'),'33');
assert.equal((await req('bob',notePath,{headers:{range:'bytes=999999-'}})).status,416);
assert.equal((await sendVoice('alice','bob','free-voice-01')).data.id,note.data.id);
assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM free_media').get().n,1);
assert.equal((await sendVoice('alice','eve','free-voice-01')).status,409);
assert.equal((await sendVoice('alice','bob','too-long-note',wav,241000)).status,400);
assert.equal((await sendVoice('alice','bob','too-large-note',new Uint8Array(524289))).status,413);
await post('bob','block',{peer:'alice',block:true});assert.equal((await sendVoice('alice','bob','blocked-voice-01')).status,403);await post('bob','block',{peer:'alice',block:false});
// A substantial 30-second 8 kHz mono WAV (480 KB), not just the tiny fixture.
const longer=new Uint8Array(480044);longer.set(wav.subarray(0,44));const view=new DataView(longer.buffer);view.setUint32(4,longer.length-8,true);view.setUint32(40,longer.length-44,true);for(let i=44;i<longer.length;i++)longer[i]=i%256;
const longNote=await sendVoice('alice','bob','free-long-voice',longer,30000);assert.equal(longNote.status,200);
assert.deepEqual(new Uint8Array(await (await req('bob','audio/'+longNote.data.id)).arrayBuffer()),longer);
const group=(await (await post('alice','groups',{name:'Free media group',members:['bob']})).json()).peer;
const groupNote=await sendVoice('bob',group.handle,'free-group-voice');assert.equal(groupNote.status,200);
const groupPath='audio/group/'+groupNote.data.id;
assert.deepEqual(new Uint8Array(await (await req('alice',groupPath)).arrayBuffer()),wav);
assert.equal((await req('eve',groupPath)).status,404);
await post('bob','groups/leave',{peer:group.handle});assert.equal((await req('bob',groupPath)).status,404);
const jpeg=new Uint8Array(64);jpeg.set([255,216,255]);jpeg.set([255,217],62);
assert.equal((await req('alice','avatar',{method:'POST',body:jpeg,headers:{'content-type':'image/jpeg'}})).status,200);
assert.deepEqual(new Uint8Array(await (await req('bob','avatar/alice')).arrayBuffer()),jpeg);
assert.equal((await post('alice','avatar?remove=1',{})).status,200);assert.equal((await req('bob','avatar/alice')).status,404);
const file=await req('alice','send-file?peer=bob&client_id=free-file-01&name=notes.txt',{method:'POST',body:'A small project document',headers:{'content-type':'text/plain'}});
assert.equal(file.status,200);const filePath='attachment/direct/'+(await file.json()).id;
assert.equal(await (await req('bob',filePath)).text(),'A small project document');
assert.equal((await req('eve',filePath)).status,404);
// A future R2 binding must not break prior D1 notes. New notes use R2.
env.VOICE=r2;
assert.equal((await (await req(null,'config')).json()).mediaMode,'r2');
assert.deepEqual(new Uint8Array(await (await req('bob',notePath)).arrayBuffer()),wav);
const future=await sendVoice('alice','bob','r2-future-note');assert.equal(future.status,200);
assert.ok(env.sqlite.prepare('SELECT audio_key FROM messages WHERE id=?').get(future.data.id).audio_key.startsWith('voice/'));
assert.deepEqual(new Uint8Array(await (await req('bob','audio/'+future.data.id)).arrayBuffer()),wav);
delete env.VOICE;
assert.equal((await req(null,'media-usage')).status,401);
const allowance=await (await req('alice','media-usage')).json();
assert.ok(allowance.used>0 && allowance.limit>=allowance.used);
assert.equal((await (await req('eve','media-usage')).json()).used,0);
env.DEVCHAT_USER_MEDIA_BYTES=allowance.used;
assert.equal((await sendVoice('alice','bob','personal-quota-cap')).status,507);
delete env.DEVCHAT_USER_MEDIA_BYTES;
assert.equal((await sendVoice('alice','bob','longer-recording',wav,121000)).status,200);
env.DEVCHAT_VOICE_MS=60000;
assert.equal((await sendVoice('alice','bob','duration-limit',wav,90000)).status,400);
delete env.DEVCHAT_VOICE_MS;
// Enforce per-deployment count quota without deleting existing chat messages.
env.sqlite.exec("WITH RECURSIVE n(x) AS (SELECT 1 UNION ALL SELECT x+1 FROM n WHERE x<2000-(SELECT count(*) FROM free_media)) INSERT INTO free_media(object_key,size,payload,created_at) SELECT 'd1/test/'||x,1,'AA==',1 FROM n");
assert.equal(env.sqlite.prepare('SELECT count(*) AS n FROM free_media').get().n,2000);
const full=await sendVoice('alice','bob','free-store-full');assert.equal(full.status,507);assert.match(full.data.error,/storage is full/);
assert.equal((await post('alice','send',{peer:'bob',body:'Text still works',client_id:'text-when-full'})).status,200);
env.sqlite.exec("DELETE FROM free_media WHERE object_key LIKE 'd1/test/%'");
console.log('PASS: no-R2 direct/group voice upload and playback, byte ranges, access controls, blocking, idempotency, size/duration restrictions, private photos/files, additive upgrade, later R2 compatibility and bounded storage with text still available.');
