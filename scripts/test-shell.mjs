import assert from 'node:assert/strict';
import {Script} from 'node:vm';
import worker from '../dist/server/index.js';
const origin='https://devchat.test';
const get=async path=>{const r=await worker.fetch(new Request(origin+path),{});assert.equal(r.status,200,path);return r.text()};
const html=await get('/'),app=await get('/app.js'),sw=await get('/sw.js');
new Script(app);new Script(sw);
const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(new Set(ids).size,ids.length,'duplicate DOM IDs');
for(const m of app.matchAll(/\$\('([^']+)'\)/g))assert.ok(ids.includes(m[1]),'missing DOM ID: '+m[1]);
const manifest=JSON.parse(await get('/manifest.webmanifest'));assert.equal(manifest.name,'DevChat');assert.equal(manifest.display,'standalone');
assert.ok(!sw.includes('/api/'),'public shell must not cache private APIs');
console.log('PASS: composed client and service worker parse, all direct DOM references exist, unique IDs, standalone manifest, no API caching.');

for(const purpose of ['any','maskable'])for(const size of [192,512]){
 const icon=manifest.icons.find(i=>i.purpose===purpose&&i.sizes===size+'x'+size);
 const r=await worker.fetch(new Request(origin+icon.src),{});
 assert.equal(r.headers.get('content-type'),'image/png');
 const data=new DataView(await r.arrayBuffer());
 assert.equal(data.getUint32(16),size);assert.equal(data.getUint32(20),size);
 assert.ok(sw.includes(icon.src));
}
console.log('PASS: standard and maskable PWA images, dimensions and offline shell coverage.');
