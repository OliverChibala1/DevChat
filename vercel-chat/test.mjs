import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {database} from './database.mjs';
import {serve} from './handler.mjs';
import {createClient} from '@libsql/client';
import {readFileSync,readdirSync} from 'node:fs';
const client=createClient({url:':memory:'});
for(const name of readdirSync('drizzle').filter(f=>f.endsWith('.sql')).sort()){
 await client.executeMultiple(readFileSync('drizzle/'+name,'utf8'));
}
const origin='https://devchat-test.vercel.app';
const bindings={DEVCHAT_AUTH_PEPPER:crypto.randomUUID(),DB:database(client),DEVCHAT_CALLS:'true'};
async function call(path,body,cookie,source=origin,ip='192.0.2.250'){
 const headers={origin:source,'x-real-ip':ip,authorization:'ignore','oai-authenticated-user-id':'ignore',cookie:'analytics=ignore; '+(cookie||'')};
 if(body)headers['content-type']='application/json';
 const response=await serve(worker,bindings,new Request(origin+'/api/'+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,headers}));
 assert.match(response.headers.get('cache-control'),/no-store/);
 return {status:response.status,data:await response.json(),session:response.headers.get('set-cookie')?.split(';')[0]};
}
try{
 assert.equal((await call('login',{},null,'https://somewhere.test')).status,403);
 assert.equal((await call('me')).status,401);
 const users=await Promise.all(['alice','bob'].map(name=>call('register',{name,email:name+'@example.test',password:'simple'})));
 const [alice,bob]=users;
 assert.ok(users.every(u=>u.status===200&&u.session));
 const peer=bob.data.profile.handle;
 assert.equal((await call('send',{peer,body:'Vercel test',client_id:crypto.randomUUID()},alice.session)).status,200);
 assert.equal((await call('chats',null,bob.session)).data.chats[0].body,'Vercel test');
 assert.equal((await call('logout',{},alice.session)).session,'__Host-devchat=');
 assert.equal((await call('me',null,alice.session)).status,401);
 const login=await call('login',{email:'alice@example.test',password:'simple'});
 assert.equal(login.data.profile.handle,alice.data.profile.handle);
 assert.equal((await call('thread?peer='+peer,null,login.session)).data.messages[0].body,'Vercel test');
 console.log('PASS: Vercel sign-in, session isolation, direct message, logout, re-login and preserved history in disposable storage.');
 const same={name:'Dev',email:'shared@example.test',password:'simple'};
 const duplicate=await Promise.all([call('register',same),call('register',same)]);
 assert.deepEqual(duplicate.map(u=>u.status).sort(),[200,409]);
 const accounts=await Promise.all(Array.from({length:100},(_,i)=>call('register',{...same,email:'member'+i+'@example.test'},null,origin,'192.0.2.'+(i+1))));
 assert.equal(accounts.filter(u=>u.status===200).length,100);
 for(let start=0;start<100;start+=20){
   const group=accounts.slice(start,start+20);
   const thread=(await call('groups',{name:'Team',members:group.slice(1).map(p=>p.data.profile.handle)},group[0].session)).data.peer;
   const sent=await Promise.all(group.map(p=>call('send',{body:'test',client_id:crypto.randomUUID(),peer:thread.handle},p.session)));
   assert.ok(sent.every(r=>r.status===200));
   const inbox=await Promise.all(group.map(p=>call('inbox?since=1',null,p.session)));
   assert.ok(inbox.every(r=>r.data.count===19));
 }
 console.log('PASS: duplicate registration race, 100 users, five groups, 100 sends and unread counts on libSQL.');
}finally{client.close()}
