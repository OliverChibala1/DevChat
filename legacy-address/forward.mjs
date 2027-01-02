// Existing installs use an embedded HTTPS origin. Keep old cookies scoped to that
// origin while sending requests to the single active DevChat service on Vercel.
const current='https://devchat-oliver.vercel.app';
const downloads='https://devchat-android.vercel.app';
const publicFiles=new Set(['/','/app.js','/style.css','/sw.js','/manifest.webmanifest','/icon-192.png','/icon-512.png','/maskable-192.png','/maskable-512.png','/favicon.png']);
const downloadFiles=new Set(['/site.css','/site.js','/icon.png','/qrcode.js','/LICENSE-qrcode.txt']);
const fail=(status,error)=>Response.json({error},{status,headers:{'cache-control':'no-store'}});
export default {
 async fetch(request){
   const u=new URL(request.url),method=request.method;
   const api=u.pathname.startsWith('/api/');
   const downloadPage=u.pathname==='/download'||u.pathname==='/download/';
   const download=downloadPage||downloadFiles.has(u.pathname)||/^\/DevChat-\d+\.\d+\.\d+\.apk$/.test(u.pathname);
   if(!publicFiles.has(u.pathname)&&!api&&!download)return fail(404,'Not found.');
   if(!api&&method==='POST')return fail(405,'Method not allowed.');
   if(!['GET','POST','HEAD'].includes(method))return fail(405,'Method not allowed.');
   if(method==='POST'&&(request.headers.get('origin')!==u.origin||request.headers.get('sec-fetch-site')==='cross-site'))return fail(403,'Request origin not allowed.');
   const h=new Headers();
   for(const key of api?['range','content-type','x-update']:['range']){
     const value=request.headers.get(key);if(value)h.set(key,value);
   }
   if(method==='POST')h.set('origin',current);
   const sid=(request.headers.get('cookie')||'').split(';').map(c=>c.trim()).find(c=>/^__Host-devchat=[a-f0-9]{64}$/.test(c));
   if(sid&&api)h.set('cookie',sid);
   try{
     // Serve the public installer here so the phone never needs to connect
     // to a blocked address. Keep credentials and query strings off that host.
     const url=download?downloads+(downloadPage?'/':u.pathname):current+u.pathname+u.search;
     const response=await fetch(url,{method,headers:h,body:method==='POST'?request.body:undefined,redirect:'manual'});
     if(response.status>=300&&response.status<400)return fail(502,'Unexpected service redirect.');
     const out=new Headers(response.headers);
     const cookie=out.get('set-cookie');
     if(cookie&&(!api||!/^__Host-devchat=(?:[a-f0-9]{64})?;/.test(cookie)||/;\s*domain=/i.test(cookie)))out.delete('set-cookie');
     out.set('cache-control','private, no-store');
     out.set('x-devchat-service','vercel');
     return new Response(response.body,{status:response.status,headers:out});
   }catch{return fail(503,'DevChat is temporarily unreachable. Please try again.')}
 }
};
