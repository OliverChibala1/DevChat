import {createServer} from 'node:http';
import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
import worker from '../dist/server/index.js';
import {localRuntime} from './local-runtime.mjs';

process.umask(0o077);
const port=Number(process.env.PORT||3000);
const testing=process.argv.includes('--ephemeral');
const shell=testing&&process.argv.includes('--android-shell');
const dir='.devchat-local';
if(!testing)mkdirSync(dir,{recursive:true});
const env=localRuntime(testing?':memory:':dir+'/preview.sqlite');
delete env.VOICE;
env.DEVCHAT_SITES_AUTH='false';
if(!testing){
 const path=dir+'/pepper';
 if(!existsSync(path))writeFileSync(path,crypto.randomUUID()+crypto.randomUUID(),{flag:'wx'});
 env.DEVCHAT_AUTH_PEPPER=readFileSync(path,'utf8');
}
createServer(async(req,res)=>{
 try{
   if(!['localhost:'+port,'127.0.0.1:'+port].includes(req.headers.host)){res.writeHead(403);return res.end()}
   if(shell&&req.method==='GET'&&['/android/','/android/app.js','/android/style.css'].includes(req.url)){
     const file=req.url.slice(9)||'index.html';
     res.writeHead(200,{'content-type':{'app.js':'application/javascript','index.html':'text/html','style.css':'text/css'}[file]});
     return res.end(readFileSync('android/app/build/generated/devchat/shell/'+file));
   }
   const chunks=[];let size=0;
   for await(const c of req){
     if((size+=c.length)>1024*1024){res.writeHead(413);return res.end()}
     chunks.push(c);
   }
   const origin='http://'+req.headers.host,url=new URL(req.url,origin);
   if(url.origin!==origin){res.writeHead(400);return res.end()}
   const headers=new Headers(req.headers);
   headers.set('cf-connecting-ip','127.0.0.1');
   const r=await worker.fetch(new Request(url,{method:req.method,headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)}),env);
   res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end('Local request failed.')}
}).listen(port,'127.0.0.1',()=>console.log('DevChat local SQLite ready at http://localhost:'+port));
