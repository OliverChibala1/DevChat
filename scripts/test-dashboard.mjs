import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {summarizeChats,filterDashboardChats} from '../worker/dashboard-tools.js';
const rows=[
 {handle:'me',name:'Myself',unread:2,online:true,body:'Private note'},
 {handle:'alice',name:'Alice Developer',unread:3,online:true,body:'JavaScript'},
 {handle:'bob',name:'Bob',unread:0,online:false,body:'Architecture'},
 {handle:'group:one',name:'API team',group:true,unread:4,online:true,body:'Sprint'},
 {handle:'group:two',name:'Design team',group:true,unread:0,body:'Interface'},
 {handle:'carol',name:'Carol',unread:0,online:null,body:'Private presence'}
];
const online=p=>p.online===true;
const display=p=>p.handle==='me'?'Saved notes':p.name;
const select=(mode,q='',reachable=true)=>filterDashboardChats(rows,mode,q,display,p=>reachable&&online(p),'me').map(p=>p.handle);
assert.deepEqual(summarizeChats(rows,online,'me'),{unread:2,groups:2,online:1});
assert.deepEqual(summarizeChats(rows,()=>false,'me'),{unread:2,groups:2,online:0});
assert.deepEqual(select('all'),rows.map(p=>p.handle));
assert.deepEqual(select('unread'),['alice','group:one']);
assert.deepEqual(select('online'),['alice']);
assert.deepEqual(select('online','',false),[]);
assert.deepEqual(select('groups',' team '),['group:one','group:two']);
assert.deepEqual(select('all','saved notes'),['me']);
assert.deepEqual(select('all',' JAVASCRIPT '),['alice']);
assert.deepEqual(select('unread','bob'),[]);
const origin='https://devchat.test';
const get=async path=>{const r=await worker.fetch(new Request(origin+path),{});assert.equal(r.status,200);return r.text()};
const html=await get('/'),app=await get('/app.js'),css=await get('/style.css'),sw=await get('/sw.js');
assert.ok(html.includes('© 2027 Oliver Chibala. All rights reserved.'));
assert.doesNotMatch(html,/DevOliver@2026/);
assert.match(app,/Owner and developer · Oliver Chibala/);
assert.deepEqual([...html.matchAll(/data-chat-filter="([^"]+)"/g)].map(m=>m[1]),['all','unread','favorites','groups','projects','archived','online']);
for(const id of ['overviewUnread','overviewGroups','overviewOnline','emptyFind','emptyGroup','emptyNotes','accountEmail','togglePassword','emailRecoveryOpen','mediaAllowance'])assert.ok(html.includes('id="'+id+'"'),id);
assert.doesNotMatch(html,/suggestAuthPassword|suggestEmailPassword|installAuth|resetHandle/);
assert.match(html,/id="accountPassword"[^>]*minlength="6"/);
assert.match(css,/\.ownerCredit\{font-size:11px/);
assert.match(css,/\[data-theme="dark"\] \.dashboardStat/);
assert.ok(sw.includes('devchat-shell-v14'),'new service worker cache');
assert.doesNotMatch(readFileSync('worker/dashboard-tools.js','utf8'),/fetch\(|localStorage|sessionStorage|indexedDB/);
console.log('PASS: dashboard counts, filters, search, hidden/offline presence, owner credit, quick action wiring, simplified authentication controls.');
