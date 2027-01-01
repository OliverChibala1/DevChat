import puppeteer from 'puppeteer-core';
import {spawn,execFileSync} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const port=process.env.ANDROID_TEST_PORT||'3218',host='http://localhost:'+port;
execFileSync(process.execPath,['scripts/android-assets.mjs','android/app/build/generated/devchat']);
const server=spawn(process.execPath,['scripts/dev.mjs','--ephemeral','--android-shell'],{env:{...process.env,PORT:port},stdio:['ignore','pipe','inherit']});
let browser;
try{
 await once(server.stdout,'data');
 browser=await puppeteer.launch({browser:'firefox',executablePath:process.env.FIREFOX_BIN||'/usr/bin/firefox',headless:true});
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
 p.setDefaultTimeout(16000);
 await p.setViewport({width:360,height:800});
 // Only the Android platform boundary is simulated. The bundled client uses
 // the real Worker routes with a local, disposable database.
 await p.evaluateOnNewDocument(()=>{
   window.calls=[];
   window.DevChatDevice={postMessage(raw){calls.push(JSON.parse(raw))}};
 });
 const send=(type,value)=>p.evaluate((type,value)=>DevChatDevice.onmessage({data:JSON.stringify({type,value})}),type,value);
 const click=async s=>{await p.waitForSelector(s,{visible:true});await p.click(s)};
 await p.goto(host+'/android/');
 await click('#registerTab');
 await p.type('#displayName','Tester');
 await p.type('#accountEmail','dev@example.test');
 await p.type('#accountPassword','simple');
 await click('#submitAuth');await click('#recoveryDialog form button');
 await p.waitForFunction(()=>calls.some(c=>c.type==='session'));
 assert.equal(await p.$eval('#installSettings',n=>n.classList.contains('hidden')),true);
 await send('incoming','Shared link from Android');
 await click('.shareTo');
 await p.waitForFunction(()=>document.querySelector('#messageInput').value==='Shared link from Android');
 assert.equal(await p.$$eval('.messageWrap',rows=>rows.length),0);
 await click('#emoji');await send('emoji','🚀');
 await click('#sendBtn');
 await p.waitForFunction(()=>document.querySelector('#messages').textContent.includes('Shared link from Android🚀'));
 await click('.messageFooter .more');
 await p.evaluate(()=>[...document.querySelectorAll('.menuItem')].find(n=>n.textContent==='Share via Android').click());
 await p.waitForFunction(()=>calls.some(c=>c.type==='share'&&c.value.includes('🚀')));
 await p.evaluate(()=>{
   const c=document.createElement('canvas');c.width=c.height=1150;
   const ctx=c.getContext('2d'),data=ctx.createImageData(c.width,c.height);
   for(let i=0;i<data.data.length;i+=4){
     data.data[i]=Math.random()*256;data.data[i+1]=Math.random()*256;data.data[i+2]=Math.random()*256;data.data[i+3]=255;
   }
   ctx.putImageData(data,0,0);
   return new Promise(resolve=>c.toBlob(b=>resolve(devchatAndroid.photo(new File([b],'photo.png',{type:'image/png'})))));
 });
 await p.waitForSelector('.sendPreview',{visible:true});
 assert.match(await p.$eval('#fileSize',n=>n.textContent),/Optimized/);
 await click('#sendFile');await click('a.attachmentLink');
 await p.waitForFunction(()=>calls.some(c=>c.type==='save'&&c.value.startsWith('/api/attachment/direct/')));
 await click('#searchThread');await click('.sheet .secondary');await click('.mediaPhoto');
 assert.ok(await p.$('.sheet .attachmentPhoto'));
 await p.reload();await p.waitForSelector('#navProfile',{visible:true});
 await click('#navProfile');
 await p.evaluate(()=>[...document.querySelectorAll('#workspace .menuItem')].find(n=>n.textContent.includes('Notifications')).click());
 await click('#togglePush');await send('alerts','on');
 assert.match(await p.$eval('#pushStatus',n=>n.textContent),/periodically/);
 assert.ok(await p.evaluate(()=>calls.some(c=>c.type==='alerts')));
 await click('#testPush');
 assert.ok(await p.evaluate(()=>calls.some(c=>c.type==='testAlerts')));
 await send('alerts','off');
 assert.equal(await p.$eval('#testPush',n=>n.offsetWidth),0);
 assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 const closeSheet=async()=>{await click('dialog[open].sheet .dialogHead button');await p.waitForFunction(()=>!document.querySelector('dialog[open]')&&!closingPanel)};
 await closeSheet();
 await p.evaluate(()=>[...document.querySelectorAll('#workspace .menuItem')].find(n=>n.textContent.includes('Invite friends')).click());
 await click('.inviteLink .actions button');
 assert.equal(await p.evaluate(()=>calls.filter(c=>c.type==='share').at(-1).value),host+'/');
 await click('.inviteLink:last-child .actions button');
 assert.equal(await p.evaluate(()=>calls.filter(c=>c.type==='share').at(-1).value),'https://devchat-android.vercel.app/');
 await closeSheet();
 await p.evaluate(()=>[...document.querySelectorAll('#workspace .menuItem')].find(n=>n.textContent.includes('Security')).click());
 await click('.sheet .menuItem');
 await p.waitForFunction(()=>document.body.textContent.includes('Text verification is currently unavailable'));
 assert.deepEqual(errors,[]);
 assert.ok(readFileSync('android/app/src/main/assets/emoji.tsv','utf8').split('\n').length>1400);
 console.log('PASS: Android shell, account, share drafts, emoji, send, photo compression, media, downloads and notification controls.');
} finally {await browser?.close();server.kill()}
