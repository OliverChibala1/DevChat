import puppeteer from 'puppeteer-core';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
const port=process.env.E2E_PORT||'3107',host='http://localhost:'+port;
const server=spawn(process.execPath,['scripts/dev.mjs','--ephemeral'],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit']});
let browser;
const errors=[];
const visible=async (p,s)=>p.waitForSelector(s,{visible:true,timeout:10000});
async function click(p,s){await visible(p,s);await p.click(s)}
async function set(p,s,value){
 await visible(p,s);await p.$eval(s,(n,v)=>{n.value=v;n.dispatchEvent(new Event('input',{bubbles:true}))},value);
}
async function button(p,label,scope='body'){
 await p.waitForFunction((scope,t)=>[...document.querySelectorAll(scope+' button')].some(n=>n.offsetWidth&&!n.disabled&&n.textContent.trim()===t),{timeout:9000},scope,label);
 await p.evaluate((scope,t)=>[...document.querySelectorAll(scope+' button')].find(n=>n.offsetWidth&&!n.disabled&&n.textContent.trim()===t).click(),scope,label);
}
async function account(name,width){
 const c=await browser.createBrowserContext(),p=await c.newPage();
 p.on('pageerror',e=>{errors.push(e.message);console.error('Client error',e.message,e.stack?.slice(0,250))});
 p.setDefaultTimeout(10000);
 await p.setViewport({width,height:800});await p.goto(host);await visible(p,'#registerTab');if(process.env.CAPTURE)await p.screenshot({path:'/tmp/dc-auth-'+width+'.png'});
 await click(p,'#registerTab');await set(p,'#displayName',name);
 await set(p,'#accountEmail',name+'@example.test');await set(p,'#accountPassword',password);
 await click(p,'#submitAuth');await click(p,'#recoveryDialog form button');
 await p.reload();await visible(p,'#navChats');return p;
}
const password=crypto.randomUUID();
try{
 await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Local test server exited')})]);
 browser=await puppeteer.launch({browser:'firefox',executablePath:process.env.FIREFOX_BIN||'/usr/bin/firefox',headless:true,extraPrefsFirefox:{
 'media.navigator.streams.fake':true,'media.navigator.permission.disabled':true,'media.autoplay.default':0,'media.cubeb.output_device':'','media.cubeb.backend':'dummy'
 }});
 if(process.env.CHECK_PREVIEW){
   const preview=await browser.newPage();await preview.goto('http://localhost:3000/');await visible(preview,'#registerTab');await preview.close();console.log('Opened localhost:3000');
 }
 const tablet=await browser.newPage();
 await tablet.setViewport({width:768,height:1024});
 await tablet.goto(host);
 await visible(tablet,'#authTheme');
 if(await tablet.evaluate(()=>document.documentElement.dataset.theme!=='dark'))await click(tablet,'#authTheme');
 const activeFields=()=>tablet.$$eval('#profileForm input:not(:disabled)',nodes=>nodes.map(n=>n.id));
 assert.deepEqual(await activeFields(),['accountEmail','accountPassword']);
 await click(tablet,'#togglePassword');
 assert.equal(await tablet.$eval('#accountPassword',n=>n.type),'text');
 await click(tablet,'#emailRecoveryOpen');await visible(tablet,'#emailRecoveryDialog');
 await tablet.keyboard.press('Escape');
 await click(tablet,'#registerTab');
 assert.deepEqual(await activeFields(),['displayName','accountEmail','accountPassword']);
 assert.equal(await tablet.$eval('#accountPassword',n=>n.type),'password');
 assert.equal(await tablet.$eval('#auth',n=>n.scrollWidth<=n.clientWidth),true);
 if(process.env.CAPTURE)await tablet.screenshot({path:'/tmp/dc-auth-dark.png'});
 await tablet.close();
 console.log('Dark tablet registration, sign-in, password visibility and recovery dialog OK');
 const a=await account('reviewer',390),b=await account('teammate',1280);
 console.log('Registration and cookie persistence OK');
 // Neither developer has opted into the public directory. Use only the
 // identity a friend can copy from Profile, then exchange a real reply.
 const friend=await b.$eval('#myHandle',n=>n.textContent);
 const profileLink=host+'/?profile='+friend;
 await a.bringToFront();await click(a,'#newChat');
 const query='#workspace input[name=query]';
 await set(a,query,'https://example.org/?profile='+friend);
 await visible(a,'#workspace .error');
 await set(a,query,'@'+friend);
 await visible(a,'#workspace article');
 assert.equal(await a.$eval('#workspace article h2',n=>n.textContent),'teammate');
 await set(a,query,'https://devchat-oliver.vercel.app/?profile='+friend);
 await a.waitForFunction(()=>document.querySelector('#workspace input').value.startsWith('https:')&&document.querySelector('#workspace article h2')?.textContent==='teammate');
 await button(a,'Message','#workspace');
 await set(a,'#messageInput','Hello from mobile');await click(a,'#sendBtn');
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Hello from mobile'));
 await b.bringToFront();await b.evaluate(()=>refreshChats());
 await b.waitForFunction(()=>[...document.querySelectorAll('.chatRow')].some(n=>n.textContent.includes('reviewer')));
 await b.evaluate(()=>[...document.querySelectorAll('.chatRow')].find(n=>n.textContent.includes('reviewer')).click());
 await b.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Hello from mobile'));
 await set(b,'#messageInput','Hello from desktop');await click(b,'#sendBtn');
 await b.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Hello from desktop'));
 await a.bringToFront();await a.evaluate(()=>refreshThread());
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Hello from desktop'));
 await a.goto(profileLink);await button(a,'Message','.sheet');await visible(a,'#messageInput');
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Hello from desktop'));
 await click(a,'#back');await visible(a,'#navChats');
 console.log('Two unlisted accounts, exact username, pasted link, direct profile link and two-way messages OK');
 await a.bringToFront();await click(a,'[data-chat-filter=archived]');
 await visible(a,'.emptyChats');
 if(process.env.CAPTURE)await a.screenshot({path:'/tmp/dc-archived.png'});
 await click(a,'[data-chat-filter=all]');await b.bringToFront();
 await click(b,'#navProfile');await button(b,'Edit profile');await set(b,'#editSkills','Python');await click(b,'#directory');await click(b,'#settingsForm .primary');
 await b.waitForFunction(()=>!document.querySelector('#settingsDialog').open);
 await a.bringToFront();await click(a,'#navDiscover');await set(a,'#workspace input','Python');await button(a,'Message','#workspace');
 await visible(a,'#messageInput');await wait(450);
 for(const width of [320,360,390,412,768,1280]){
   await a.setViewport({width,height:760});await wait(140);
   const fits=await a.evaluate(()=>['#composer','#micBtn','#messageInput','#thread'].every(sel=>{const r=document.querySelector(sel).getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1}));
   assert(fits,'composer overflow at '+width);
 }
 await a.setViewport({width:390,height:800});
 console.log('Discovery, profile and responsive layout OK');
 await click(a,'#codeBtn');
 const code=Array.from({length:26},(_,i)=>'# line '+(i+1)).join('\n')+'\nprint(missing)';
 await set(a,'.sheet [name=title]','Debug this');await set(a,'.sheet textarea',code);await click(a,'.sheet form .primary');
 await visible(a,'.codeMessage');if(process.env.CAPTURE)await a.screenshot({path:'/tmp/dc-chat.png'});await button(a,'Review','.codeMessage');await click(a,'.fullscreen .sourceLine:nth-child(27)');await button(a,'Voice note','.fullscreen');
 await a.waitForFunction(()=>!document.querySelector('#stopVoice').disabled&&document.querySelector('#stopVoice').offsetWidth>0);
 await wait(900);await click(a,'#pauseVoice');await wait(240);await click(a,'#pauseVoice');await wait(1700);
 await click(a,'#stopVoice');await visible(a,'#sendVoice');
 await a.evaluate(async()=>{
   const send=XMLHttpRequest.prototype.send;
   let attempts=0;
   XMLHttpRequest.prototype.send=function(data){
     if(data instanceof Blob&&++attempts===1){this.dispatchEvent(new Event('error'));this.dispatchEvent(new Event('loadend'));return}
     return send.call(this,data);
   };
   try{
     await sendVoice();
     if(attempts!==1||!voiceSession?.blob||voiceSession.phase!=='review')throw Error('Voice draft lost after interruption');
   }finally{XMLHttpRequest.prototype.send=send}
 });
 await click(a,'#sendVoice');await visible(a,'.voiceMessageBubble');
 console.log('Voice recording with simulated mic OK');
 await b.bringToFront();await click(b,'#navChats');await b.evaluate(()=>refreshChats());await click(b,'.chatRow');
 await click(b,'.voiceMessageBubble .playNote');
 await b.waitForFunction(()=>document.querySelector('.voiceMessageBubble input').valueAsNumber>60);
 assert.match(await b.$eval('.voiceMessageBubble .quote',n=>n.textContent),/L27/);
 await click(b,'.voiceMessageBubble .speed');await click(b,'.voiceMessageBubble .playNote');
 console.log('Second session decoded and advanced received audio on line 27');
 await button(b,'Review','.codeMessage');await button(b,'Revise','.fullscreen');await set(b,'.sheet textarea',code.replace('missing','42'));await click(b,'.sheet form .primary');
 await button(b,'Compare','.codeMessage');await visible(b,'.compare .changed');
 await a.bringToFront();await a.evaluate(()=>refreshThread());await button(a,'Compare','.codeMessage');await button(a,'Accept solution','.sheet');
 await a.waitForFunction(()=>document.querySelector('.codeMessage').textContent.includes('Accepted solution'));
 console.log('Code review and acceptance OK');
 await button(a,'Review','.codeMessage');await click(a,'.fullscreen .sourceLine:nth-child(27)');await button(a,'Assign task','.fullscreen');
 await set(a,'.sheet [name=title]','Fix missing variable');await a.select('.sheet [name=assignee]',await b.$eval('#myHandle',n=>n.textContent));await click(a,'.sheet form .primary');
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Fix missing variable'));
 assert.match(await a.$eval('#messages .messageWrap:last-child .quote',n=>n.textContent),/L27/);
 await set(a,'#messageInput','first draft');await click(a,'#sendBtn');await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('first draft'));
 await click(a,'#messages .messageWrap:last-child .more');await button(a,'Edit','.menu');
 await set(a,'#messageInput','fixed draft');await click(a,'#sendBtn');await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Edited'));
 await b.bringToFront();await b.evaluate(()=>{document.querySelector('.sheet .iconBtn').click();return refreshThread()});
 await b.waitForFunction(()=>document.querySelector('#messages').textContent.includes('fixed draft'));
 await click(b,'#messages .messageWrap:last-child .more');await button(b,'👍','.menu');
 await b.waitForFunction(()=>document.querySelector('#messages').textContent.includes('👍 1'));
 await a.bringToFront();await a.evaluate(()=>refreshThread());
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('👍 1'));
 await click(a,'#attachBtn');await visible(a,'.menu');await a.goBack();
 await a.waitForFunction(()=>!document.querySelector('dialog[open]')&&document.querySelector('#thread').offsetWidth);
 await set(a,'#messageInput','return to this');await wait(450);await click(a,'#back');
 await visible(a,'#workspace');await click(a,'#navChats');await click(a,'.chatRow');
 await a.waitForFunction(()=>document.querySelector('#messageInput').value==='return to this');
 console.log('Line task, synchronized edits and reactions, Back and draft OK');
 await a.evaluate(async()=>{
   await navigator.serviceWorker.ready;
   const list=await caches.keys();if(!list.some(k=>k.startsWith('devchat-shell-')))throw Error('Shell cache missing');
   if(!offlineEnabled)await document.querySelector('#toggleOffline').onclick();
   if(!offlineEnabled)throw Error('Queue disabled');
   const original=window.fetch;
   window.fetch=async(...args)=>{
     if(args[0]==='/api/send'){await new Promise(resolve=>setTimeout(resolve,200));throw TypeError('Simulated interruption')}
     return original(...args);
   };
   await send();window.fetch=original;
   if(queueRows.length!==1)throw Error('Outbox missing');
   await flushQueue(true);await flushQueue(true);
 });
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('return to this'));
 assert.equal(await a.evaluate(()=>threadRows.filter(m=>m.body==='return to this').length),1);
 await click(a,'#attachBtn');await button(a,'Document','.menu');
 await a.evaluate(()=>{const dt=new DataTransfer();dt.items.add(new File(['Hello'],'sample.txt',{type:'text/plain'}));const f=document.querySelector('#fileInput');f.files=dt.files;f.dispatchEvent(new Event('change'))});
 await click(a,'#sendFile');await visible(a,'.attachmentLink');
 await b.bringToFront();await b.evaluate(()=>refreshThread());await visible(b,'.attachmentLink');
 assert.equal(await b.evaluate(async()=>await (await fetch(document.querySelector('.attachmentLink').href)).text()),'Hello');
 console.log('Simulated interrupted send, encrypted queue replay, PWA cache and authenticated file OK');
 await a.bringToFront();await click(a,'#back');await visible(a,'#navProjects');await click(a,'#navProjects');await a.waitForFunction(()=>document.querySelector('#navProjects').matches('[aria-current]'));
 await button(a,'New project');await visible(a,'#createGroupBtn');
 assert.equal(await a.$eval('#advancedProject',n=>n.open),false);
 if(process.env.CAPTURE)await a.screenshot({path:'/tmp/dc-project.png'});
 await click(a,'#advancedProject summary');await a.setViewport({width:360,height:480});
 assert.ok(await a.evaluate(()=>['createGroupBtn','cancelProject'].every(id=>{
   const r=document.getElementById(id).getBoundingClientRect();return r.top>=0&&r.bottom<=innerHeight&&r.right<=innerWidth;
 })));
 await a.setViewport({width:390,height:800});await click(a,'#advancedProject summary');
 await click(a,'#memberPicker .menuItem');await set(a,'#groupName','Python team');await set(a,'#projectDescription','Build a parser together');await click(a,'#createGroupBtn');
 await visible(a,'#messageInput');await click(a,'#attachBtn');await button(a,'Task','.menu');
 await set(a,'.sheet [name=title]','Write tests');await a.select('.sheet [name=assignee]',await b.$eval('#myHandle',n=>n.textContent));await click(a,'.sheet form .primary');
 await a.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Write tests'));
 await click(a,'#back');await button(a,'Workspace');await button(a,'Tasks','.sheet');await visible(a,'.board select');
 await a.select('.board select','Completed');await a.waitForFunction(()=>document.querySelector('.column:last-child')?.textContent.includes('Write tests'));
 await button(a,'Overview','.sheet');await a.waitForFunction(()=>document.querySelector('.projectContent')?.textContent.includes('1 of 1'));
 console.log('Project member picker, board and progress OK');
 await a.goBack();await a.waitForFunction(()=>!document.querySelector('dialog[open]'));
 await click(a,'#navUpdates');await click(a,'.updateComposer summary');await set(a,'#workspace [name=body]','Milestone reached');await a.select('#workspace [name=audience]','Everyone');await button(a,'Post update','#workspace');
 await a.waitForFunction(()=>document.querySelector('#workspace').textContent.includes('Milestone reached'));
 await button(a,'Save','#workspace');await button(a,'Edit','#workspace');
 await set(a,'.sheet [name=body]','Milestone reached · **parser** · `v1` https://github.com/example/parser <img src=x>');
 await button(a,'Save changes','.sheet');await visible(a,'.updateBody .repoLink');
 assert.equal(await a.$eval('.updateBody',n=>!n.querySelector('img')&&n.querySelector('strong').textContent==='parser'&&n.querySelector('code').textContent==='v1'),true);
 if(process.env.CAPTURE)await a.screenshot({path:'/tmp/dc-updates.png'});
 await click(a,'#navProfile');await button(a,'QR code','#workspace');await visible(a,'.sheet canvas');await a.goBack();
 await a.waitForFunction(()=>!document.querySelector('dialog[open]'));
 await button(a,'Sign out  ›','#workspace');await visible(a,'#submitAuth');
 await set(a,'#accountEmail','reviewer@example.test');await set(a,'#accountPassword',password);await click(a,'#submitAuth');await visible(a,'#navChats');
 await b.bringToFront();await click(b,'#navUpdates');
 await b.waitForFunction(()=>document.querySelector('#workspace').textContent.includes('Milestone reached'));
 console.log('Updates, QR, logout and independent sign-in OK');
 assert.deepEqual(errors,[]);
} catch(e){
 for(const p of await browser?.pages()||[])try{console.error(await p.evaluate(()=>({path:location.pathname,dialogs:[...document.querySelectorAll('dialog[open] h2')].map(n=>n.textContent),errors:[...document.querySelectorAll('.error,.feedback,#toast')].filter(n=>n.offsetWidth).map(n=>n.textContent),hit:document.elementFromPoint(innerWidth/2,innerHeight-34)?.outerHTML.slice(0,100),nav:history.state,visible:document.visibilityState}))) }catch{}
 throw e;
}finally{await browser?.close();server.kill()}
