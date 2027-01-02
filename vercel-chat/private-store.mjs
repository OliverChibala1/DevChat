// Server only. Never hand a storage credential or a public download URL to a client.
import {put, get, del} from '@vercel/blob';

export function privateStore(token){
 const opts={token,access:'private'};
 return {
   async put(path,bytes){
     const result=await put(path,bytes,{...opts,contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:false});
     if(result.pathname!==path)throw Error('unexpected_blob_path');
   },
   async read(path,start,end){
     const result=await get(path,{...opts,headers:{Range:'bytes='+start+'-'+end}});
     if(!result?.stream)return null;
     const range=result.headers.get('content-range');
     if((range&&!range.startsWith('bytes '+start+'-'+end+'/'))||(!range&&start!==0)||result.blob.size!==end-start+1){
       await result.stream.cancel();throw Error('unexpected_blob_range');
     }
     return result.stream;
   },
   async remove(paths){await del(paths,{token})}
 };
}
