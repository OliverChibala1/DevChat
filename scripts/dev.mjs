import {createServer} from 'node:http';
import worker from '../dist/server/index.js';
import {localRuntime} from './local-runtime.mjs';
const env=localRuntime();
createServer(async(req,res)=>{try{const chunks=[];for await(const c of req)chunks.push(c);const url=new URL(req.url,'http://'+req.headers.host);
if(url.pathname==='/signin-with-chatgpt'){res.writeHead(302,{location:'/', 'set-cookie':'devchat_preview=local-user; Path=/; HttpOnly; SameSite=Lax'});return res.end()}
if(url.pathname==='/signout-with-chatgpt'){res.writeHead(302,{location:'/', 'set-cookie':'devchat_preview=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax'});return res.end()}
const h=new Headers(req.headers);h.delete('oai-authenticated-user-id');if(/(?:^|; *)devchat_preview=local-user(?:;|$)/.test(req.headers.cookie||''))h.set('oai-authenticated-user-id','preview-user');
if(req.method==='POST'&&h.has('origin')&&new URL(h.get('origin')).host===url.host)h.set('origin',url.origin);
const r=await worker.fetch(new Request(url,{method:req.method,headers:h,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),env);res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))}catch(e){res.writeHead(500);res.end(String(e))}}).listen(Number(process.env.PORT||3000),'127.0.0.1',()=>console.log('DevChat preview ready. Local preview identity only.'));
