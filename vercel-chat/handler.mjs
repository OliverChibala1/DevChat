import {ipAddress,waitUntil} from '@vercel/functions';
export function serve(app,bindings,request){
   // Derive the rate-limit key from the Vercel edge. Ignore client identity headers.
   const headers=new Headers();
   for(const key of ['content-type','content-length','origin','range','x-update','sec-fetch-site','cookie']){
     if(request.headers.has(key))headers.set(key,request.headers.get(key));
   }
   headers.set('cf-connecting-ip',ipAddress(request)||'unknown');
   const input=new Request(request,{headers});
   return app.fetch(input,bindings,{waitUntil});
}
