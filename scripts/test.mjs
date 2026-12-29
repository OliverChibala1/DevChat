import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import { localRuntime,fixtureWav } from './local-runtime.mjs';
const env=localRuntime();
const {DB,VOICE,objects}=env;
const origin='https://devchat.test';
const cookies=new Map(),password='Example-secret-password-123';
async function req(id,path,body,custom={}){const r=await worker.fetch(new Request(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{...(id&&cookies.has(id)?{cookie:cookies.get(id)}:{}),...(body===undefined?{}:{origin,'content-type':'application/json'}),...custom},body:body===undefined?undefined:JSON.stringify(body)}),env);const cookie=r.headers.get('set-cookie');if(id&&cookie&&r.ok)cookies.set(id,cookie.split(';')[0]);return {status:r.status,data:await r.json(),cookie}}
assert.equal((await req(null,'me')).status,401);
assert.equal((await req('alice','me')).status,401);
let aliceRecovery;
for(const [id,name] of [['alice','Alice'],['bob','Bob'],['eve','Eve']]){
 const result=await req(id,'register',{handle:id,name,email:id+'@example.test',password});
 assert.equal(result.status,200);assert.ok(result.cookie.includes('HttpOnly')&&result.cookie.includes('Secure')&&result.cookie.includes('SameSite=Lax'));
 assert.equal(result.data.profile.email,id+'@example.test');assert.equal(result.data.recoveryCode.length,32);
 if(id==='alice')aliceRecovery=result.data.recoveryCode;
}
assert.equal((await req('eve','profile',{handle:'alice',name:'Fake',email:'eve@example.test'})).status,400);
assert.equal((await req('bob','search?q=alice')).data.results[0].email,undefined);
assert.equal((await req('bob','me')).data.profile.email,'bob@example.test');
assert.deepEqual((await req('bob','search?q=alice')).data.results.map(p=>p.handle),['alice']);
assert.equal((await req('alice','send',{peer:'bob',body:'Hey Bob!',client_id:'message-alice-1'},{origin:'https://evil.test'})).status,403);
assert.equal((await req('alice','send',{peer:'bob',body:'Hey Bob!',client_id:'message-alice-1'})).status,200);
assert.equal((await req('alice','send',{peer:'bob',body:'Hey Bob!',client_id:'message-alice-1'})).status,200);
assert.equal((await req('bob','chats')).data.chats[0].unread,1);
const b=(await req('bob','thread?peer=alice')).data;
assert.equal(b.messages.length,1);assert.equal(b.messages[0].body,'Hey Bob!');assert.equal(b.messages[0].outgoing,0);
assert.equal((await req('eve','thread?peer=alice')).data.messages.length,0);
assert.equal((await req('eve','chats')).data.chats.length,0);
await req('bob','read',{peer:'alice',last:b.messages[0].id});assert.equal((await req('bob','chats')).data.chats[0].unread,0);
assert.equal((await req('bob','send',{peer:'alice',body:'Hello Alice',client_id:'message-bob-001'})).status,200);
assert.equal((await req('alice','thread?peer=bob')).data.messages.length,2);
assert.equal((await req('alice','send',{peer:'alice',body:'Private note',client_id:'private-note-1'})).status,200);
assert.equal((await req('alice','thread?peer=alice')).data.messages[0].body,'Private note');
await req('bob','block',{peer:'alice',block:true});
assert.equal((await req('alice','send',{peer:'bob',body:'Blocked?',client_id:'message-blocked-1'})).status,403);
await req('bob','block',{peer:'alice',block:false});
assert.equal((await req('alice','send',{peer:'bob',body:'Again',client_id:'message-unblocked-1'})).status,200);
assert.equal((await req(null,'thread?peer=alice')).status,401);
console.log('PASS: registration, exact username search, identity-required APIs, origin checks, two-way chat, message isolation, unread and read handling, duplicate prevention, saved notes, blocking, and history.');

// Verify that migration preserves an existing message.
const migrated=new DatabaseSync(':memory:');
migrated.exec(readFileSync('drizzle/0000_chat.sql','utf8').replaceAll('--> statement-breakpoint',''));
migrated.exec("INSERT INTO profiles VALUES('old','old','Old profile',1,1); INSERT INTO messages(sender,recipient,body,created_at,client_id) VALUES('old','old','Original message',1,'original-message')");
migrated.exec(readFileSync('drizzle/0001_voice_notes.sql','utf8').replaceAll('--> statement-breakpoint',''));
assert.equal(migrated.prepare('SELECT body FROM messages').get().body,'Original message');
assert.equal(migrated.prepare('SELECT kind FROM messages').get().kind,'text');
migrated.close();
const wav=fixtureWav();
async function upload(id,peer,client,body=wav,options={}){
 const url=origin+'/api/send-voice?'+new URLSearchParams({peer,client_id:client,duration_ms:String(options.duration??500)});
 const h={...(id&&cookies.has(id)?{cookie:cookies.get(id)}:{}),origin,'content-type':'audio/wav',...options.headers};
 const res=await worker.fetch(new Request(url,{method:'POST',headers:h,body}),env);
 return {status:res.status,data:await res.json()};
}
async function download(id,n,method='GET',range){
 return worker.fetch(new Request(origin+'/api/audio/'+n,{method,headers:{...(id&&cookies.has(id)?{cookie:cookies.get(id)}:{}),...(range?{range}:{})}}),env);
}
assert.equal((await upload(null,'bob','no-auth-voice')).status,401);
assert.equal((await upload('alice','bob','wrong-origin',wav,{headers:{origin:'https://evil.test'}})).status,403);
assert.equal((await upload('alice','bob','unsupported-type',wav,{headers:{'content-type':'text/html'}})).status,400);
assert.equal((await upload('alice','bob','invalid-audio',new Uint8Array(100))).status,400);
assert.equal((await upload('alice','bob','duration-too-long',wav,{duration:999999})).status,400);
assert.equal((await upload('alice','bob','size-too-large',wav,{headers:{'content-length':String(7*1024*1024)}})).status,413);
assert.equal((await upload('alice','bob','size-stream-too-large',new Uint8Array(6*1024*1024+1))).status,413);
const sent=await upload('alice','bob','alice-voice-1234');assert.equal(sent.status,200);const vid=sent.data.id;
assert.equal(objects.size,1);
assert.equal((await upload('alice','bob','alice-voice-1234')).data.id,vid);assert.equal(objects.size,1);
assert.equal((await upload('alice','eve','alice-voice-1234')).status,409);
assert.equal((await upload('alice','bob','message-alice-1')).status,409);
const incoming=(await req('bob','thread?peer=alice')).data.messages.at(-1);assert.equal(incoming.kind,'voice');assert.equal(incoming.audio_duration_ms,500);assert.equal(incoming.id,vid);assert.equal(incoming.outgoing,0);assert.equal(incoming.audio_key,undefined);
const latest=(await req('bob','chats')).data.chats[0];assert.equal(latest.kind,'voice');assert.ok(latest.unread>=1);
const received=await download('bob',vid);assert.equal(received.status,200);assert.equal(received.headers.get('content-type'),'audio/wav');assert.deepEqual(new Uint8Array(await received.arrayBuffer()),wav);
assert.equal((await download('alice',vid)).status,200);
assert.equal((await download('eve',vid)).status,404);
assert.equal((await download(null,vid)).status,401);
assert.equal((await download('eve',vid,'HEAD')).status,404);
const head=await download('bob',vid,'HEAD');assert.equal(head.status,200);assert.equal(head.headers.get('content-length'),String(wav.length));
const partial=await download('bob',vid,'GET','bytes=0-31');assert.equal(partial.status,206);assert.equal(partial.headers.get('content-range'),'bytes 0-31/'+wav.length);assert.deepEqual(new Uint8Array(await partial.arrayBuffer()),wav.slice(0,32));
const suffix=await download('bob',vid,'GET','bytes=-20');assert.equal(suffix.status,206);assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()),wav.slice(-20));
assert.equal((await download('bob',vid,'GET','bytes=999999-')).status,416);
await req('bob','block',{peer:'alice',block:true});assert.equal((await upload('alice','bob','alice-blocked-voice')).status,403);
await req('bob','block',{peer:'alice',block:false});
const own=await upload('alice','alice','alice-self-voice');assert.equal(own.status,200);assert.equal((await download('alice',own.data.id)).status,200);
console.log('PASS: additive migration, voice upload, format and size restrictions, replay protection, private storage, authorization, range streaming, blocked-user handling, saved notes and text compatibility.');

// Verify separate login, private email, recovery, logout and existing profile linking.
const savedAliceCookie=cookies.get('alice');
assert.equal((await req('alice','logout',{})).status,200);assert.equal((await req('alice','me')).status,401);
assert.equal((await req('alice','me',undefined,{cookie:savedAliceCookie})).status,401);
assert.equal((await req('alice','login',{handle:'alice',password:'wrong-password-999'})).status,401);
assert.equal((await req('alice','login',{handle:'alice',password})).status,200);
const previous=cookies.get('alice');
const reset=await req('alice','recover',{handle:'alice',password:'New-example-password-321',recoveryCode:aliceRecovery});assert.equal(reset.status,200);assert.notEqual(reset.data.recoveryCode,aliceRecovery);
assert.equal((await req('alice','me',undefined,{cookie:previous})).status,401);
assert.equal((await req('alice','recover',{handle:'alice',password:'Another-new-password-321',recoveryCode:aliceRecovery})).status,401);
assert.equal((await req('alice','profile',{handle:'alice',name:'Alice Updated',email:'newalice@example.test'})).data.profile.email,'newalice@example.test');
assert.equal((await req('bob','search?q=alice')).data.results[0].email,undefined);
// Independent deployments must reject forged platform headers; hosting's trusted migration is opt-in.
env.DEVCHAT_SITES_AUTH='false';
assert.equal((await req(null,'me',undefined,{'oai-authenticated-user-id':'forged-id'})).status,401);
env.DEVCHAT_SITES_AUTH='true';
env.sqlite.prepare('INSERT INTO profiles(id,handle,name,created_at,last_seen) VALUES(?,?,?,?,?)').run('legacy-user-id','legacy_user','Legacy User',1,1);
const migration=await req(null,'me',undefined,{'oai-authenticated-user-id':'legacy-user-id','oai-authenticated-user-email':'legacy@example.test'});assert.equal(migration.data.legacy.handle,'legacy_user');
assert.equal((await req('legacy','link',{email:'legacy@example.test',password},{'oai-authenticated-user-id':'legacy-user-id'})).status,200);
assert.equal((await req('legacy','me')).data.profile.handle,'legacy_user');
assert.equal((await req(null,'me',undefined,{'oai-authenticated-user-id':'legacy-user-id'})).status,401);
const jpeg=new Uint8Array(64);jpeg.set([255,216,255]);jpeg.set([255,217],62);
const photo=await worker.fetch(new Request(origin+'/api/avatar',{method:'POST',headers:{cookie:cookies.get('alice'),origin,'content-type':'image/jpeg'},body:jpeg}),env);assert.equal(photo.status,200);assert.ok((await photo.json()).profile.avatar_version>0);
assert.ok((await req('bob','search?q=alice')).data.results[0].avatar_version>0);
async function getPhoto(cookie){return worker.fetch(new Request(origin+'/api/avatar/alice',{headers:cookie?{cookie}:undefined}),env)}
assert.equal((await getPhoto()).status,401);const photoResp=await getPhoto(cookies.get('bob'));assert.equal(photoResp.status,200);assert.deepEqual(new Uint8Array(await photoResp.arrayBuffer()),jpeg);
assert.equal((await req('alice','avatar?remove=1',{})).status,200);assert.equal((await getPhoto(cookies.get('bob'))).status,404);
for(const path of ['/manifest.webmanifest','/sw.js','/icon-192.png','/icon-512.png'])assert.equal((await worker.fetch(new Request(origin+path),env)).status,200);
console.log('PASS: independent accounts, secure cookie sessions, sign-out, recovery rotation, owner-only email, safe legacy migration, profile photo upload/read/remove and installable app assets.');

// Developer collaboration: existing private messages remain private, and project groups
// do not expose messages, members or attachments to accounts outside the group.
const group=(await req('alice','groups',{name:'API team',members:['bob']})).data.peer;
assert.ok(group.group&&group.handle.startsWith('group:'));
assert.equal((await req('eve','thread?peer='+encodeURIComponent(group.handle))).status,404);
assert.equal((await req('eve','send',{peer:group.handle,body:'Intrusion',client_id:'intrusion-01'})).status,404);
assert.equal((await req('alice','send',{peer:group.handle,body:'Hello team',client_id:'group-msg-01'})).status,200);
assert.equal((await req('alice','send',{peer:group.handle,body:'Hello team',client_id:'group-msg-01'})).status,200);
assert.equal((await req('bob','send',{peer:group.handle,body:'const ready = true;',kind:'code',client_id:'group-code-01'})).status,200);
const groupThread=(await req('bob','thread?peer='+encodeURIComponent(group.handle))).data;
assert.deepEqual(groupThread.messages.map(m=>m.kind),['text','code']);
assert.equal(groupThread.messages[1].sender_name,'Bob');
assert.equal(groupThread.peer.members.length,2);
assert.ok(groupThread.peer.members.every(p=>!p.email));
assert.equal((await req('bob','chats')).data.chats.find(p=>p.handle===group.handle).unread,1);
await req('bob','read',{peer:group.handle,last:groupThread.messages.at(-1).id});
assert.equal((await req('bob','chats')).data.chats.find(p=>p.handle===group.handle).unread,0);
assert.ok(!(await req('eve','chats')).data.chats.some(p=>p.handle===group.handle));
assert.equal((await req('alice','send',{peer:'bob',body:'console.log("hello")',kind:'code',client_id:'direct-code-01'})).status,200);
assert.equal((await req('bob','thread?peer=alice')).data.messages.at(-1).kind,'code');
async function uploadFile(id,peer,client,name,body,mime='text/plain',extra={}){
 const res=await worker.fetch(new Request(origin+'/api/send-file?'+new URLSearchParams({peer,client_id:client,name}),{method:'POST',headers:{cookie:cookies.get(id)||'',origin,'content-type':mime,...extra},body}),env);
 return {status:res.status,data:await res.json()};
}
const file=await uploadFile('alice','bob','direct-file-01','notes.txt','DevChat notes');assert.equal(file.status,200);
assert.equal((await uploadFile('alice','bob','direct-file-01','notes.txt','DevChat notes')).data.id,file.data.id);
assert.equal((await uploadFile('alice','eve','direct-file-01','notes.txt','DevChat notes')).status,409);
const groupFile=await uploadFile('bob',group.handle,'group-file-01','team.json','{"ready":true}','application/json');assert.equal(groupFile.status,200);
assert.equal((await uploadFile('eve',group.handle,'group-file-02','bad.txt','no')).status,404);
assert.equal((await uploadFile('bob','alice','huge-file-01','too-large.txt','x','text/plain',{'content-length':String(11*1024*1024)})).status,413);
assert.equal((await uploadFile('bob','alice','wrong-origin-file','no.txt','x','text/plain',{origin:'https://evil.test'})).status,403);
async function fetchFile(id,kind,mid,preview=false){return worker.fetch(new Request(origin+'/api/attachment/'+kind+'/'+mid+(preview?'?preview=1':''),{headers:{cookie:cookies.get(id)||''}}),env)}
const directFile=await fetchFile('bob','direct',file.data.id);assert.equal(directFile.status,200);assert.equal(await directFile.text(),'DevChat notes');assert.equal(directFile.headers.get('content-type'),'application/octet-stream');assert.ok(directFile.headers.get('content-disposition').startsWith('attachment;'));
assert.equal((await fetchFile('eve','direct',file.data.id)).status,404);
assert.equal((await fetchFile('eve','group',groupFile.data.id)).status,404);
assert.equal(await (await fetchFile('alice','group',groupFile.data.id)).text(),'{"ready":true}');
const photoShare=await uploadFile('alice','bob','photo-share-01','photo.jpg',jpeg,'image/jpeg');assert.equal(photoShare.status,200);
assert.equal((await fetchFile('bob','direct',photoShare.data.id,true)).headers.get('content-type'),'image/jpeg');
const htmlShare=await uploadFile('alice','bob','html-share-01','test.html','<script>alert(1)</script>','text/html');assert.equal(htmlShare.status,200);
const dl=await fetchFile('bob','direct',htmlShare.data.id,true);assert.equal(dl.headers.get('content-type'),'application/octet-stream');assert.ok(dl.headers.get('content-disposition').startsWith('attachment;'));
assert.equal((await req('bob','groups/leave',{peer:group.handle})).status,200);
assert.equal((await fetchFile('bob','group',groupFile.data.id)).status,404);
assert.equal((await req('bob','thread?peer='+encodeURIComponent(group.handle))).status,404);
assert.equal((await req('alice','thread?peer='+encodeURIComponent(group.handle))).status,200);
assert.equal((await req('alice','groups',{name:'Missing user',members:['no_such_user']})).status,400);
const home=await (await worker.fetch(new Request(origin+'/'),env)).text();assert.ok(!home.includes('ChatGPT'));assert.ok(home.includes('Create project group'));
assert.equal(JSON.parse(await (await worker.fetch(new Request(origin+'/manifest.webmanifest'),env)).text()).display,'standalone');
console.log('PASS: private group creation, membership and leave, group code messages, unread handling, idempotency, direct and group file sharing, photo preview, download isolation, hostile HTML forced download, and independent DevChat install metadata.');
const group2=(await req('alice','groups',{name:'Voice team',members:['bob']})).data.peer;
const groupVoice=await upload('bob',group2.handle,'group-voice-01');assert.equal(groupVoice.status,200);
const groupVoiceId=groupVoice.data.id;
async function groupAudio(id,range){return worker.fetch(new Request(origin+'/api/audio/group/'+groupVoiceId,{headers:{cookie:cookies.get(id)||'',...(range?{range}:{})}}),env)}
assert.deepEqual(new Uint8Array(await (await groupAudio('alice')).arrayBuffer()),wav);
assert.equal((await groupAudio('eve')).status,404);
assert.equal((await groupAudio('alice','bytes=0-31')).status,206);
assert.equal((await req('alice','thread?peer='+encodeURIComponent(group2.handle))).data.messages[0].audio_duration_ms,500);
assert.equal((await upload('eve',group2.handle,'outsider-voice')).status,404);
await req('bob','groups/leave',{peer:group2.handle});assert.equal((await groupAudio('bob')).status,404);
console.log('PASS: private project group voice recording upload, playback metadata, byte ranges and revoked membership.');

// Email recovery provider is represented by a captured test mailbox, never network calls.
const mailbox=[];env.DEVCHAT_TEST_MAILER={send:async mail=>mailbox.push(mail)};
assert.equal((await req(null,'config')).data.emailReady,true);
assert.equal((await req('bob','me')).data.profile.email_verified,0);
assert.equal((await req('bob','email/verify-request',{})).status,200);
const verifyBob=mailbox.at(-1);assert.equal(verifyBob.to,'bob@example.test');assert.equal(verifyBob.purpose,'verify');
assert.equal((await req('eve','email/verify-confirm',{code:verifyBob.code})).status,401);
assert.equal((await req('bob','email/verify-confirm',{code:verifyBob.code})).status,200);
assert.equal((await req('bob','me')).data.profile.email_verified,1);
assert.equal((await req('bob','email/verify-confirm',{code:verifyBob.code})).status,401);
const noMail=mailbox.length;
assert.equal((await req(null,'email/reset-request',{handle:'bob',email:'not-bob@example.test'})).status,200);
assert.equal(mailbox.length,noMail);
const bobBefore=cookies.get('bob');
assert.equal((await req(null,'email/reset-request',{handle:'bob',email:'bob@example.test'})).status,200);
const resetBob=mailbox.at(-1);assert.equal(resetBob.purpose,'reset');
assert.equal((await req('eve','email/reset-confirm',{handle:'eve',email:'eve@example.test',password:'Test-new-password-123',code:resetBob.code})).status,401);
const newBobPassword='New-Bob-secure-123456';
assert.equal((await req('bob','email/reset-confirm',{handle:'bob',email:'bob@example.test',password:newBobPassword,code:resetBob.code})).status,200);
assert.equal((await req('bob','me',undefined,{cookie:bobBefore})).status,401);
assert.equal((await req('bob','email/reset-confirm',{handle:'bob',email:'bob@example.test',password:'Other-new-password-123',code:resetBob.code})).status,401);
assert.equal((await req('bob','login',{handle:'bob',password:newBobPassword})).status,200);
assert.equal((await req('bob','profile',{name:'Bob',handle:'bob',email:'bob2@example.test'})).status,403);
assert.equal((await req('bob','profile',{name:'Bob',handle:'bob',email:'bob2@example.test',current_password:newBobPassword})).data.profile.email_verified,0);
assert.equal((await req('eve','search?q=bob')).data.results[0].email,undefined);
console.log('PASS: configured email provider, account-bound verification, verified-email reset, wrong-account denial, single-use reset, revocation, and email-change invalidation.');

// VAPID notifications: test with a generated fixture key, never a production credential.
const vapid=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
env.DEVCHAT_VAPID_PRIVATE_JWK=JSON.stringify(await crypto.subtle.exportKey('jwk',vapid.privateKey));
env.DEVCHAT_VAPID_PUBLIC_KEY=Buffer.from(await crypto.subtle.exportKey('raw',vapid.publicKey)).toString('base64url');
env.DEVCHAT_PUSH_SUBJECT='mailto:devchat-test@example.test';
const pushes=[];env.DEVCHAT_TEST_PUSH={send:async payload=>{pushes.push(payload);return {status:201}}};
const bobEndpoint='https://fcm.googleapis.com/fcm/send/devchat-test-fixture';
assert.equal((await req(null,'push/subscribe',{endpoint:bobEndpoint})).status,401);
assert.equal((await req('bob','push/subscribe',{endpoint:'https://127.0.0.1/private'})).status,400);
assert.equal((await req('bob','push/subscribe',{endpoint:'https://fcm.googleapis.com.evil.test/push'})).status,400);
assert.equal((await req('bob','push/subscribe',{endpoint:bobEndpoint})).status,200);
assert.equal((await req('eve','push/subscribe',{endpoint:bobEndpoint})).status,409);
assert.equal((await req('alice','send',{peer:'bob',body:'Notification test',client_id:'push-message-1'})).status,200);
assert.equal(pushes.length,1);assert.equal(pushes[0].endpoint,bobEndpoint);
const jwt=/vapid t=([^,]+), k=/.exec(pushes[0].authorization)[1],parts=jwt.split('.');
assert.equal(JSON.parse(Buffer.from(parts[1],'base64url')).aud,'https://fcm.googleapis.com');
assert.ok(await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},vapid.publicKey,Buffer.from(parts[2],'base64url'),new TextEncoder().encode(parts[0]+'.'+parts[1])));
assert.equal((await req('alice','send',{peer:'bob',body:'Notification test',client_id:'push-message-1'})).status,200);assert.equal(pushes.length,1);
await req('eve','push/unsubscribe',{endpoint:bobEndpoint});
assert.ok(env.sqlite.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint=?').get(bobEndpoint));
await req('bob','push/unsubscribe',{endpoint:bobEndpoint});
assert.equal(env.sqlite.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint=?').get(bobEndpoint),undefined);
console.log('PASS: Web Push opt-in, endpoint allowlist, account isolation, VAPID signature and audience, generic notifications and replay suppression.');

// Calls exchange only authorized signaling data.
const offer={type:'offer',sdp:'v=0\r\ns=DevChat test offer\r\n'},answer={type:'answer',sdp:'v=0\r\ns=DevChat test answer\r\n'};
assert.equal((await req(null,'calls/ice')).status,401);
assert.equal((await req('alice','calls/ice')).data.relay,false);
const call=await req('alice','calls/start',{peer:'bob',mode:'video',offer});assert.equal(call.status,200);const cid=call.data.call.id;
assert.equal((await req('eve','calls/status?id='+cid)).status,404);
assert.equal((await req('eve','calls/incoming')).data.call,null);
assert.equal((await req('bob','calls/incoming')).data.call.id,cid);
assert.equal((await req('alice','calls/answer?id='+cid,{answer})).status,409);
assert.equal((await req('bob','calls/answer?id='+cid,{answer})).status,200);
assert.equal((await req('alice','calls/status?id='+cid)).data.call.state,'accepted');
const candidate={candidate:'candidate:1 1 UDP 123 192.0.2.1 12345 typ host',sdpMid:'0',sdpMLineIndex:0};
assert.equal((await req('alice','calls/candidate?id='+cid,{candidate})).status,200);
assert.equal((await req('eve','calls/candidate?id='+cid,{candidate})).status,404);
assert.equal((await req('bob','calls/status?id='+cid)).data.candidates[0].candidate.candidate,candidate.candidate);
assert.equal((await req('alice','calls/status?id='+cid)).data.candidates.length,0);
assert.equal((await req('bob','calls/start',{peer:'eve',mode:'voice',offer})).status,409);
assert.equal((await req('eve','calls/end?id='+cid,{})).status,404);
assert.equal((await req('alice','calls/end?id='+cid,{})).status,200);
assert.equal((await req('bob','calls/status?id='+cid)).data.call.state,'ended');
await req('bob','block',{peer:'alice',block:true});assert.equal((await req('alice','calls/start',{peer:'bob',mode:'voice',offer})).status,403);await req('bob','block',{peer:'alice',block:false});
const decline=await req('alice','calls/start',{peer:'bob',mode:'voice',offer});assert.equal(decline.status,200);assert.equal((await req('bob','calls/end?id='+decline.data.call.id,{decline:true})).status,200);assert.equal((await req('alice','calls/status?id='+decline.data.call.id)).data.call.state,'declined');
console.log('PASS: WebRTC signaling, call participant isolation, incoming/answer/decline/end, ICE exchange, concurrent-call protection and blocking.');

// Reports permit only visible evidence. Admin identity is an immutable account ID.
const eveId=(await req('eve','me')).data.profile.account_id;env.DEVCHAT_ADMIN_PROFILE_ID=eveId;
assert.equal((await req('alice','admin/status')).data.admin,false);
assert.equal((await req('eve','admin/status')).data.admin,true);
assert.equal((await req('bob','admin/reports')).status,403);
assert.equal((await req('alice','report',{peer:'alice',reason:'spam',details:'Self report'})).status,400);
assert.equal((await req('eve','report',{peer:'alice',message_id:file.data.id,reason:'spam'})).status,404);
const reportable=(await req('bob','thread?peer=alice')).data.messages.filter(m=>!m.outgoing&&m.kind==='text').at(-1);
assert.equal((await req('bob','report',{peer:'alice',message_id:reportable.id,reason:'spam',details:'Fixture report'})).status,200);
const reports=(await req('eve','admin/reports')).data.reports;assert.equal(reports[0].target_handle,'alice');assert.equal(reports[0].excerpt,reportable.body);
assert.equal((await req('bob','admin/action',{report:reports[0].id,action:'suspend'})).status,403);
assert.equal((await req('eve','admin/action',{report:reports[0].id,action:'suspend'})).status,200);
assert.equal((await req('alice','me')).status,401);
assert.equal((await req('alice','login',{handle:'alice',password:'New-example-password-321'})).status,403);
assert.equal((await req('eve','admin/reports?status=resolved')).data.reports[0].suspended,1);
assert.equal((await req('eve','admin/action',{report:reports[0].id,action:'unsuspend'})).status,200);
assert.equal((await req('alice','login',{handle:'alice',password:'New-example-password-321'})).status,200);
assert.equal(env.sqlite.prepare('SELECT COUNT(*) AS n FROM moderation_audit').get().n,2);
console.log('PASS: evidence-scoped reports, owner-only administration, suspension and session revocation, restore access, and audit history.');

// Rich public profile and session-scoped, privacy-aware presence.
assert.equal((await req(null,'profile/view?handle=alice')).status,401);
assert.equal((await req(null,'presence',{})).status,401);
const ownAlice=(await req('alice','me')).data.profile;
const aliceProfile={handle:'alice',name:'Alice Developer',email:ownAlice.email,about:'Building tools for developers.',developer_role:'Software engineer',skills:'JavaScript, SQL',share_presence:true};
assert.equal((await req('alice','profile',{...aliceProfile,about:'x'.repeat(161)})).status,400);
assert.equal((await req('alice','profile',{...aliceProfile,share_presence:'yes'})).status,400);
assert.equal((await req('alice','profile',aliceProfile)).status,200);
assert.equal((await req('alice','me')).data.profile.skills,'JavaScript, SQL');
assert.equal((await req('alice','presence',{}, {origin:'https://evil.test'})).status,403);
assert.equal((await req('alice','presence',{profile_id:eveId})).status,200);
let viewed=(await req('bob','profile/view?handle=alice')).data.profile;
assert.equal(viewed.online,true);assert.equal(viewed.about,aliceProfile.about);assert.equal(viewed.developer_role,aliceProfile.developer_role);assert.equal(viewed.email,undefined);assert.equal(viewed.account_id,undefined);
assert.equal((await req('bob','search?q=alice')).data.results[0].online,true);
assert.equal((await req('bob','chats')).data.chats.find(x=>x.handle==='alice').online,true);
assert.equal((await req('bob','thread?peer=alice')).data.peer.online,true);
await req('alice','profile',{...aliceProfile,share_presence:false});
for(const p of [(await req('bob','profile/view?handle=alice')).data.profile,(await req('bob','search?q=alice')).data.results[0],(await req('bob','chats')).data.chats.find(x=>x.handle==='alice'),(await req('bob','thread?peer=alice')).data.peer]){
 assert.equal(p.online,null);assert.equal(p.last_seen,null);assert.equal(p.email,undefined);
}
await req('alice','profile',aliceProfile);
await req('bob','block',{peer:'alice',block:true});
assert.equal((await req('bob','thread?peer=alice')).data.peer.online,null);
assert.equal((await req('bob','chats')).data.chats.find(x=>x.handle==='alice').last_seen,null);
await req('bob','block',{peer:'alice',block:false});
env.sqlite.prepare('UPDATE sessions SET last_active=? WHERE profile_id=?').run(Date.now()-100000,ownAlice.account_id);
assert.equal((await req('bob','profile/view?handle=alice')).data.profile.online,false);
await req('alice','presence',{});
const sessionOne=cookies.get('alice');
assert.equal((await req('alice','login',{handle:'alice',password:'New-example-password-321'})).status,200);
await req('alice','presence',{});
assert.equal((await req('alice','logout',{})).status,200);
assert.equal((await req('bob','profile/view?handle=alice')).data.profile.online,true);
cookies.set('alice',sessionOne);
assert.equal((await req('alice','logout',{})).status,200);
assert.equal((await req('bob','profile/view?handle=alice')).data.profile.online,false);
const upgrade=new DatabaseSync(':memory:');
for(const name of ['0000_chat.sql','0001_voice_notes.sql','0002_accounts_profiles.sql','0003_collaboration.sql','0004_release_features.sql'])upgrade.exec(readFileSync('drizzle/'+name,'utf8').replaceAll('--> statement-breakpoint',''));
upgrade.exec("INSERT INTO profiles(id,handle,name,created_at,last_seen,email) VALUES('keep','keeper','Keep Me',1,1,'keep@example.test'); INSERT INTO sessions(token_hash,profile_id,expires_at) VALUES('fixture','keep',9999999999999); INSERT INTO messages(sender,recipient,body,created_at,client_id) VALUES('keep','keep','Keep this message',1,'keep-message')");
upgrade.exec(readFileSync('drizzle/0005_profiles_presence.sql','utf8').replaceAll('--> statement-breakpoint',''));
assert.equal(upgrade.prepare("SELECT name FROM profiles WHERE id='keep'").get().name,'Keep Me');
assert.equal(upgrade.prepare("SELECT about FROM profiles WHERE id='keep'").get().about,'');
assert.equal(upgrade.prepare("SELECT last_active FROM sessions WHERE profile_id='keep'").get().last_active,0);
assert.equal(upgrade.prepare('SELECT body FROM messages').get().body,'Keep this message');
upgrade.close();
console.log('PASS: profile field validation, public/private separation, authenticated foreground presence, expiry, multi-session sign-out, privacy and blocking, additive migration.');
