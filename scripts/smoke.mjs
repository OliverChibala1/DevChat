import assert from 'node:assert/strict';
const url=new URL(process.argv[2]||'');assert.equal(url.protocol,'https:');assert.equal(url.pathname,'/');assert.ok(!url.username&&!url.password&&!url.search&&!url.hash);
const get=async path=>fetch(new URL(path,url),{redirect:'error',signal:AbortSignal.timeout(15000)});
for(const p of ['/','/app.js','/style.css','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/maskable-192.png','/maskable-512.png','/favicon.png'])assert.equal((await get(p)).status,200,p);
const me=await get('/api/me');assert.equal(me.status,401);
const r=await get('/api/config');assert.equal(r.status,200);const c=await r.json();
console.log('Public shell and private auth endpoint smoke checks passed. Configuration: ',JSON.stringify({accountsReady:c.accountsReady,emailReady:c.emailReady,pushReady:!!c.pushPublicKey,turnReady:c.turnReady,callsReady:c.callsReady}));
