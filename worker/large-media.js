// Large chat attachments only. A file has one or two immutable private parts.
// The database holds reservations, sizes and object references, never these bytes.
const CHAT_PART=3*1024*1024,CHAT_MAX=5*1024*1024;
const CHAT_POOL=768*1024*1024,CHAT_PERSON=80*1024*1024,CHAT_OBJECTS=1200;
const chatKey=key=>typeof key==='string'&&/^chat-v1\/[a-f0-9-]{36}$/.test(key);
const chatTables=new WeakMap();
async function ensureChatTable(db){
 if(!chatTables.has(db)){
   const init=db.prepare(`CREATE TABLE IF NOT EXISTS chat_blob_usage (
     object_key TEXT PRIMARY KEY, owner TEXT NOT NULL, binding TEXT NOT NULL,
     size INTEGER NOT NULL CHECK(size BETWEEN 1 AND 5242880),
     state TEXT NOT NULL, created_at INTEGER NOT NULL
   )`).bind().run().catch(e=>{chatTables.delete(db);throw e});
   chatTables.set(db,init);
 }
 await chatTables.get(db);
}
async function chatQuota(db,id){
 await ensureChatTable(db);
 const row=await db.prepare(`SELECT COALESCE(SUM(size),0) total, COUNT(*) + COALESCE(SUM(size>?),0) parts,
   COALESCE(SUM(CASE WHEN owner=? THEN size ELSE 0 END),0) used FROM chat_blob_usage`).bind(CHAT_PART,id).first();
 return {used:row.used,limit:CHAT_PERSON,nearCapacity:row.total>=CHAT_POOL*.85||row.parts>=CHAT_OBJECTS*.85};
}
async function releaseUnsent(env,key){
 const db=env.DB;
 if(!chatKey(key))return;
 // The completed state is committed atomically with the message. Never remove it.
 const row=await db.prepare("UPDATE chat_blob_usage SET state='discard' WHERE object_key=? AND state<>'saved' RETURNING size").bind(key).first();
 if(!row)return;
 await env.CHAT_BLOBS.remove(row.size>CHAT_PART?[key+'/0',key+'/1']:[key+'/0']);
 await db.prepare("DELETE FROM chat_blob_usage WHERE object_key=? AND state='discard'").bind(key).run();
}
async function expireUnsent(env){
 const rows=await env.DB.prepare("SELECT object_key FROM chat_blob_usage WHERE state<>'saved' AND created_at<? ORDER BY created_at LIMIT 2").bind(Date.now()-3600000).all();
 for(const row of rows.results)await releaseUnsent(env,row.object_key);
}
async function reserveChatFile(env,id,size,binding){
 const db=env.DB;
 await ensureChatTable(db);
 await expireUnsent(env).catch(()=>{});
 const key='chat-v1/'+crypto.randomUUID();
 const row=await db.prepare(`INSERT INTO chat_blob_usage(object_key,owner,binding,size,state,created_at)
   SELECT ?,?,?,?,'writing',? FROM (
     SELECT COALESCE(SUM(size),0) total,COUNT(*)+COALESCE(SUM(size>?),0) parts,
     COALESCE(SUM(CASE WHEN owner=? THEN size ELSE 0 END),0) person FROM chat_blob_usage
   ) WHERE total+?<=? AND parts+?<=? AND person+?<=? RETURNING object_key`)
   .bind(key,id,binding,size,Date.now(),CHAT_PART,id,size,CHAT_POOL,size>CHAT_PART?2:1,CHAT_OBJECTS,size,CHAT_PERSON).first();
 if(!row){
   const q=await chatQuota(db,id);
   throw Error(q.used+size>q.limit?'personal_media_full':'media_capacity_reached');
 }
 return key;
}
async function chatUpload(env,id,request,url,media,kind,mime,metadata){
 const voice=kind==='voice',max=voice?media.maxAudioBytes:media.maxFileBytes;
 const part=url.searchParams.get('part'),total=Number(url.searchParams.get('total'));
 const bad=()=>({response:fail('Invalid file part. Start the upload again.',400)});
 if(part&&(!env.CHAT_BLOBS||!['first','last'].includes(part)||!Number.isSafeInteger(total)||total<=CHAT_PART||total>max))return bad();
 const expected=part==='first'?CHAT_PART:total-CHAT_PART;
 let bytes;
 try{bytes=await boundedBytes(request,part?expected:max)}
 catch{ return {response:fail('Choose a file up to '+Math.floor(max/1024)+' KiB.',413)} }
 if(part&&bytes.length!==expected)return bad();
 if(!bytes.length)return {response:fail('Choose a non-empty file.')};
 if(voice&&part!=='last'&&!validAudio(bytes,mime))return {response:fail('That recording is empty or is not a supported audio file.')};
 if(!env.CHAT_BLOBS||(!part&&bytes.length<=FREE_MEDIA_BYTES)){
   const key=await media.key(kind);
   await media.put(key,bytes,{httpMetadata:{contentType:mime}});
   return {key,size:bytes.length};
 }
 const size=part?total:bytes.length;
 const binding=await digest(JSON.stringify([kind,mime,size,...metadata]));
 let key;
 if(part==='last'){
   key=url.searchParams.get('ticket');
   if(!chatKey(key))return bad();
   await ensureChatTable(env.DB);
   const claimed=await env.DB.prepare(`UPDATE chat_blob_usage SET state='writing'
     WHERE object_key=? AND owner=? AND binding=? AND state='ready' AND created_at>? RETURNING size`)
     .bind(key,id,binding,Date.now()-1800000).first();
   if(!claimed)return bad();
 }else key=await reserveChatFile(env,id,size,binding);
 try{
   if(!part&&size>CHAT_PART){
     await env.CHAT_BLOBS.put(key+'/0',bytes.subarray(0,CHAT_PART));
     await env.CHAT_BLOBS.put(key+'/1',bytes.subarray(CHAT_PART));
   }else await env.CHAT_BLOBS.put(key+(part==='last'?'/1':'/0'),bytes);
   if(part==='first'){
     await env.DB.prepare("UPDATE chat_blob_usage SET state='ready' WHERE object_key=? AND state='writing'").bind(key).run();
     return {response:json({ticket:key})};
   }
   return {key,size};
 }catch{
   await releaseUnsent(env,key).catch(()=>{});
   return {response:fail('Private storage is unavailable. Please retry. Text messaging is still available.',503)};
 }
}
async function commitChatUpload(db,media,key,insert){
 try{
   if(chatKey(key))await db.batch([insert,db.prepare("UPDATE chat_blob_usage SET state='saved' WHERE object_key=? AND state='writing' AND changes()=1").bind(key)]);
   else await insert.run();
 }catch(e){await media.delete(key).catch(()=>{});throw e}
}
async function readChatBlob(env,key,range,headOnly=false){
 if(!env.CHAT_BLOBS)return null;
 const row=await env.DB.prepare("SELECT size FROM chat_blob_usage WHERE object_key=? AND state='saved'").bind(key).first();
 if(!row)return null;
 if(headOnly)return {size:row.size};
 const offset=range?.offset??0,length=range?.length??row.size;
 if(offset<0||length<=0||offset+length>row.size)return null;
 const streams=[];
 try{
   for(let part=Math.floor(offset/CHAT_PART);part*CHAT_PART<offset+length;part++){
     const from=Math.max(0,offset-part*CHAT_PART),to=Math.min(CHAT_PART,offset+length-part*CHAT_PART)-1;
     const stream=await env.CHAT_BLOBS.read(key+'/'+part,from,to);
     if(!stream)throw Error('missing_blob_part');
     streams.push(stream);
   }
 }catch{
   await Promise.allSettled(streams.map(s=>s.cancel()));
   throw Error('blob_unavailable');
 }
 if(streams.length===1)return {body:streams[0],size:length};
 const readers=streams.map(s=>s.getReader());
 const cancel=()=>Promise.allSettled(readers.map(r=>r.cancel()));
 return {size:length,body:new ReadableStream({
   async pull(controller){
     try{
       while(readers.length){
         const {value,done}=await readers[0].read();
         if(!done){controller.enqueue(value);return}
         readers.shift().releaseLock();
       }
       controller.close();
     }catch(e){await cancel();controller.error(e)}
   },cancel
 })};
}
