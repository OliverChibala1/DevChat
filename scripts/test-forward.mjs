import assert from 'node:assert/strict';
import relay from '../legacy-address/forward.mjs';

const origin='https://devchat.oliverchibala.workers.dev';
const app='https://devchat-oliver.vercel.app';
const downloads='https://devchat-android.vercel.app';
const session='__Host-devchat='+'a'.repeat(64);
const cookie='other=x; '+session;
const request=(path,method='GET',extra={})=>relay.fetch(new Request(origin+path,{
  method, headers:{cookie,origin,...extra},body:method==='POST'?'{}':undefined
}));
const original=globalThis.fetch;
let calls=0,url,init,status=200;
try {
  globalThis.fetch=async (input,options)=>{
    calls++;
    url=input;init=options;
    assert.equal(options.redirect,'manual');
    return new Response('sample',{status,headers:{'set-cookie':session+'; Secure; Path=/; HttpOnly'}});
  };
  for(const path of ['/download','/download/','/site.js','/qrcode.js','/site.css','/icon.png','/DevChat-3.3.1.apk']){
    const r=await request(path+'?private=test','GET',{range:'bytes=0-50','x-update':'secret'});
    assert.equal(url,downloads+(path.startsWith('/download')?'/':path));
    assert.equal(init.headers.get('range'),'bytes=0-50');
    assert.ok(!init.headers.has('cookie')&&!init.headers.has('x-update'));
    assert.ok(!r.headers.has('set-cookie'));
    assert.equal(await r.text(),'sample');
  }
  const before=calls;
  assert.equal((await request('/download','POST')).status,405);
  assert.equal((await request('/other.apk')).status,404);
  assert.equal((await request('//other.test/')).status,404);
  assert.equal((await request('/api/login','POST',{origin:'https://other.test'})).status,403);
  assert.equal(calls,before);
  await request('/api/inbox?since=10');
  assert.equal(url,app+'/api/inbox?since=10');
  assert.equal(init.headers.get('cookie'),session);
  const auth=await request('/api/login','POST');
  assert.equal(init.headers.get('origin'),app);
  assert.ok(auth.headers.get('set-cookie').startsWith(session));
  status=302;
  assert.equal((await request('/download')).status,502);
  globalThis.fetch=async()=>{throw Error('Network down')};
  assert.equal((await request('/')).status,503);
  console.log('PASS: Vercel forwarding, APK path restrictions, range, cookie isolation, origin and redirect checks.');
} finally { globalThis.fetch=original; }
