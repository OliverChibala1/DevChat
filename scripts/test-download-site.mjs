// Run with the isolated output directory printed by scripts/download-site.mjs.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFileSync} from 'node:fs';
import {once} from 'node:events';
import {join} from 'node:path';
import puppeteer from 'puppeteer-core';

const stage=process.argv[2];
const read=name=>readFileSync(join(stage,name));
const html=read('index.html').toString();
const path=html.match(/href="(\/DevChat-[\d.]+\.apk)"/)[1];
const bytes=read(path.slice(1));
const files={'/site.js':'text/javascript','/site.css':'text/css','/qrcode.js':'text/javascript','/icon.png':'image/png'};
let corrupt=false,interrupt=true;
const requests=[];
const server=createServer((req,res)=>{
 if(req.url==='/download'||req.url==='/'){
   res.writeHead(200,{'content-type':'text/html; charset=utf-8'});
   return res.end(html);
 }
 if(Object.hasOwn(files,req.url)){
   res.writeHead(200,{'content-type':files[req.url]});return res.end(read(req.url.slice(1)));
 }
 if(req.url!==path){res.writeHead(404);return res.end()}
 const [,a,b]=req.headers.range.match(/^bytes=(\d+)-(\d+)$/);
 requests.push(+a);
 if(interrupt&&+a===0){interrupt=false;res.writeHead(503);return res.end()}
 const chunk=Buffer.from(bytes.subarray(+a,+b+1));
 if(corrupt&&+a===0)chunk[0]^=1;
 res.writeHead(206,{'Content-Range':'bytes '+a+'-'+b+'/'+bytes.length});
 setTimeout(()=>res.end(chunk),90);
});
server.listen(0,'127.0.0.1');
await once(server,'listening');
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
 browser=await puppeteer.launch({browser:'firefox',headless:true,executablePath:process.env.FIREFOX_BIN||'/usr/bin/firefox'});
 const p=await browser.newPage(),errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.setViewport({width:360,height:800});
 await p.goto(origin+'/download');
 assert.equal(await p.$eval('.web',e=>e.href),origin+'/');
 assert.equal(await p.evaluate(()=>shareURL),origin+'/download');
 await p.click('#resumeApk');
 await p.waitForFunction(()=>document.querySelector('progress').value>0);
 await p.click('#resumeApk');
 await p.waitForFunction(()=>document.getElementById('resumeApk').textContent==='Resume download');
 assert.ok(await p.$eval('progress',el=>el.value>0));
 await p.click('#resumeApk');
 await p.waitForSelector('#saveApk',{visible:true});
 const actual=await p.$eval('#saveApk',async e=>[e.download,(await (await fetch(e.href)).blob()).size]);
 assert.deepEqual(actual,[path.slice(1),bytes.length]);
 assert.ok(requests.filter(s=>s===0).length>=2);
 assert.equal(requests.filter(s=>s===524288).length,1);
 assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 corrupt=true;
 await p.goto(origin+'/');
 await p.click('#resumeApk');
 await p.waitForFunction(()=>document.getElementById('resumeApk').textContent==='Retry download');
 assert.ok(await p.$eval('#saveApk',e=>e.hidden&&!e.hasAttribute('href')));
 assert.deepEqual(errors,[]);
 console.log('PASS: Firefox mobile layout, alternate links, interruption, pause, resume, APK verification and corrupted download rejection.');
}finally{await browser?.close();server.close()}
