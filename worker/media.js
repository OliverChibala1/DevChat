// Free-plan media fallback. Objects are private; only the existing authenticated
// avatar, message, and group-member routes may access them. R2 keys remain
// compatible, and D1-prefixed keys remain readable after upgrading to R2.
const FREE_MEDIA_BYTES=512*1024;
const FREE_MEDIA_CAPACITY=48*1024*1024; // ~64 MiB base64 plus database overhead.
const FREE_MEDIA_OBJECTS=2000;
const FREE_VOICE_MS=240000;
function setting(value,fallback,max){
 const n=Number(value);return Number.isSafeInteger(n)&&n>0?Math.min(n,max):fallback;
}
function accountLimit(env){
 const total=mediaCapacity(env).maxBytes;
 return Math.min(total,setting(env.DEVCHAT_USER_MEDIA_BYTES,12*1024*1024,total));
}
// Keep keys opaque. Old media still counts toward the global quota.
async function mediaOwner(id){return (await digest('media-owner:'+id)).slice(0,32)}
async function mediaUsage(env,id){
 if(env.VOICE)return {managed:false};
 const caps=mediaCapacity(env),owner=await mediaOwner(id);
 const row=await env.DB.prepare('SELECT COALESCE(SUM(CASE WHEN object_key GLOB ? THEN size ELSE 0 END),0) AS used,COALESCE(SUM(size),0) AS total,COUNT(*) AS objects FROM free_media').bind('d1/*/'+owner+'/*').first();
 return {managed:true,large:env.CHAT_BLOBS?await chatQuota(env.DB,id):undefined,used:row.used,limit:accountLimit(env),nearCapacity:row.total>=caps.maxBytes*.85||row.objects>=caps.maxObjects*.85};
}
function mediaCapacity(env){const cap=(v,d)=>Number.isSafeInteger(+v)&&+v>0?+v:d;return {maxBytes:cap(env.DEVCHAT_MEDIA_BYTES,FREE_MEDIA_CAPACITY),maxObjects:cap(env.DEVCHAT_MEDIA_OBJECTS,FREE_MEDIA_OBJECTS)}}
function mediaLimits(env){
 if(env.CHAT_BLOBS)return {mediaMode:'private',partBytes:CHAT_PART,maxAudioBytes:CHAT_MAX,maxFileBytes:CHAT_MAX,maxVoiceDurationMs:720000};
 const r2=!!env.VOICE;
 return {mediaMode:r2?'r2':'d1',maxAudioBytes:setting(env.DEVCHAT_VOICE_BYTES,r2?6*1024*1024:FREE_MEDIA_BYTES,r2?6*1024*1024:FREE_MEDIA_BYTES),
 maxFileBytes:setting(env.DEVCHAT_FILE_BYTES,r2?10*1024*1024:FREE_MEDIA_BYTES,r2?10*1024*1024:FREE_MEDIA_BYTES),
 maxVoiceDurationMs:setting(env.DEVCHAT_VOICE_MS,r2?120000:FREE_VOICE_MS,r2?900000:FREE_VOICE_MS)};
}
function mediaEncode(bytes){
 if(typeof bytes.toBase64==='function')return bytes.toBase64();
 // Multiple-of-three chunks avoid padding in the middle of the string.
 const parts=[];for(let i=0;i<bytes.length;i+=24576)parts.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));return parts.join('');
}
function mediaDecode(value){
 if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(value);
 const raw=atob(value),out=new Uint8Array(raw.length);for(let i=0;i<raw.length;i++)out[i]=raw.charCodeAt(i);return out;
}
function devchatMedia(env,id){
 const db=env.DB,limits=mediaLimits(env),isD1=key=>typeof key==='string'&&key.startsWith('d1/');
 return {
   ...limits,
   key:async kind=>(!env.VOICE?'d1/'+kind+'/'+await mediaOwner(id):kind)+'/'+crypto.randomUUID(),
   async put(key,bytes,options){
     if(!isD1(key)){if(!env.VOICE)throw Error('media_not_available');return env.VOICE.put(key,bytes,options)}
     if(!(bytes instanceof Uint8Array)||!bytes.length||bytes.length>FREE_MEDIA_BYTES)throw Error('media_size_exceeded');
     const payload=mediaEncode(bytes),owner=await mediaOwner(id);
     // The quota check and insert are one SQL statement, so concurrent writers
     // cannot each reserve the same remaining space.
     const saved=await db.prepare('INSERT INTO free_media(object_key,size,payload,created_at) SELECT ?,?,?,? FROM (SELECT COALESCE(SUM(size),0) AS used,COUNT(*) AS objects,COALESCE(SUM(CASE WHEN object_key GLOB ? THEN size ELSE 0 END),0) AS personal FROM free_media) WHERE used+?<=? AND objects<? AND personal+?<=? RETURNING object_key').bind(key,bytes.length,payload,Date.now(),'d1/*/'+owner+'/*',bytes.length,mediaCapacity(env).maxBytes,mediaCapacity(env).maxObjects,bytes.length,accountLimit(env)).first();
     if(!saved){const usage=await mediaUsage(env,id);throw Error(usage.used+bytes.length>usage.limit?'personal_media_full':'media_capacity_reached')}
   },
   async head(key){
     if(chatKey(key))return readChatBlob(env,key,null,true);
     if(!isD1(key))return env.VOICE?env.VOICE.head(key):null;
     const meta=await db.prepare('SELECT size FROM free_media WHERE object_key=?').bind(key).first();
     return meta?{size:meta.size}:null;
   },
   async get(key,options){
     if(chatKey(key))return readChatBlob(env,key,options?.range);
     if(!isD1(key))return env.VOICE?env.VOICE.get(key,options):null;
     const range=options?.range;
     if(!range){
       const row=await db.prepare('SELECT size,payload FROM free_media WHERE object_key=?').bind(key).first();
       if(!row)return null;const body=mediaDecode(row.payload);
       if(body.length!==row.size)throw Error('media_corrupt');return {size:row.size,body};
     }
     const {offset,length}=range;
     if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(length)||offset<0||length<1)return null;
     // Base64 encodes three bytes in four characters. Read only the aligned
     // segment needed for this HTTP byte range rather than the entire object.
     const start=Math.floor(offset/3)*3,first=(start/3)*4+1,chars=(Math.ceil((offset+length)/3)-start/3)*4;
     const row=await db.prepare('SELECT size,substr(payload,?,?) AS segment FROM free_media WHERE object_key=?').bind(first,chars,key).first();
     if(!row||offset+length>row.size)return null;
     const body=mediaDecode(row.segment).subarray(offset-start,offset-start+length);
     if(body.length!==length)throw Error('media_corrupt');return {size:row.size,body};
   },
   async delete(key){
     if(chatKey(key))return releaseUnsent(env,key);
     if(!isD1(key)){if(env.VOICE)return env.VOICE.delete(key);return}
     await db.prepare('DELETE FROM free_media WHERE object_key=?').bind(key).run();
   }
 };
}
