const headers={'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'same-origin'};
const json=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{...headers,'content-type':'application/json; charset=utf-8'}});
const fail=(message,status=400)=>json({error:message},status);
const clean=(s,max)=>typeof s==='string'?s.trim().slice(0,max):'';
const validHandle=s=>/^[a-z0-9_]{3,24}$/.test(s);
const profileCols='handle,name,last_seen,avatar_version,about,developer_role,skills,share_presence,share_reads,directory,details,preferences,cover_version';
const getProfile=(db,id)=>db.prepare('SELECT '+profileCols+' FROM profiles WHERE id=?').bind(id).first();
const byHandle=(db,handle)=>db.prepare('SELECT id,'+profileCols+' FROM profiles WHERE handle=?').bind(handle).first();
const byUsername=(db,name)=>db.prepare("SELECT id,"+profileCols+" FROM profiles WHERE handle=? OR json_extract(details,'$.username')=? ORDER BY handle=? DESC LIMIT 1").bind(name,name,name).first();
const GROUP_ID=/^group:[a-f0-9-]{36}$/;
const groupId=value=>typeof value==='string'&&GROUP_ID.test(value)?value.slice(6):null;
async function groupFor(db,id,group){return db.prepare('SELECT g.id,g.name,g.owner,g.created_at,g.details,g.photo_version,m.read_id,m.role FROM dev_groups g JOIN group_members m ON g.id=m.group_id WHERE g.id=? AND m.profile_id=?').bind(group,id).first()}
function groupProfile(g,memberCount){return {handle:'group:'+g.id,name:g.name,group:true,member_count:memberCount,last_seen:0,avatar_version:g.photo_version||0}}
const attachTypes=new Set(['image/jpeg','image/png','image/webp','image/gif','application/pdf','text/plain','text/markdown','application/json','application/zip','application/octet-stream']);
const attachmentMime=kind=>attachTypes.has(kind)?kind:'application/octet-stream';
function safeFileName(value){return clean(value,120).replace(/[\\/\x00-\x1f\x7f]/g,'_')||'attachment'}
const PRESENCE_WINDOW_MS=75000;
// Expire presence on the server; a stale browser session never stays online forever.
const publicProfile=(p,visible=false,online=false)=>({handle:p.handle,name:p.name,last_seen:visible?p.last_seen:null,online:visible?!!online:null,avatar_version:p.avatar_version,about:p.about||'',developer_role:p.developer_role||'',skills:p.skills||'',cover_version:p.cover_version||0,details:p.details?JSON.parse(p.details):{}});
async function viewedProfile(db,p,viewer){
 const visible=(p.id===viewer||p.share_presence===1)&&!await isBlocked(db,viewer,p.id)&&!await suspended(db,p.id);
 const now=Date.now();
 const active=visible&&await db.prepare('SELECT 1 FROM sessions WHERE profile_id=? AND expires_at>? AND last_active>? LIMIT 1').bind(p.id,now,now-PRESENCE_WINDOW_MS).first();
 const result=publicProfile(p,visible,active),options=JSON.parse(p.preferences||'{}');
 if(p.id!==viewer){
   if(options.privateProfile||await isBlocked(db,viewer,p.id))Object.assign(result,{about:'',developer_role:'',skills:'',details:{},cover_version:0});
   if(options.hideSeen)result.last_seen=null;
   if(options.hideOnline)result.online=null;
 }
 return result;
}
const isBlocked=async(db,a,b)=>!!(await db.prepare('SELECT 1 FROM blocks WHERE (owner=? AND peer=?) OR (owner=? AND peer=?)').bind(a,b,b,a).first());
async function input(request){if(!request.headers.get('content-type')?.startsWith('application/json'))throw new Error('bad_input');const raw=await request.text();if(raw.length>16000)throw new Error('bad_input');try{const b=JSON.parse(raw);if(!b||typeof b!=='object'||Array.isArray(b))throw Error();return b}catch{throw new Error('bad_input')}}
const audioMimes=new Set(['audio/webm','audio/ogg','audio/mp4','audio/x-m4a','audio/wav','audio/x-wav','audio/mpeg']);
async function boundedBytes(request,max){
 const declared=request.headers.get('content-length');
 if(declared&&Number(declared)>max)throw new Error('audio_too_large');
 if(!request.body)throw new Error('bad_audio');
 const reader=request.body.getReader();let size=0;const parts=[];
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new Error('audio_too_large')}parts.push(value)}}
 finally{reader.releaseLock()}
 const bytes=new Uint8Array(size);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.byteLength}return bytes;
}
function validAudio(bytes,mime){
 if(bytes.length<32)return false;
 const chars=(start,length)=>String.fromCharCode(...bytes.slice(start,start+length));
 if(mime==='audio/webm')return bytes[0]===0x1a&&bytes[1]===0x45&&bytes[2]===0xdf&&bytes[3]===0xa3;
 if(mime==='audio/ogg')return chars(0,4)==='OggS';
 if(mime==='audio/mp4'||mime==='audio/x-m4a')return chars(4,4)==='ftyp';
 if(mime==='audio/wav'||mime==='audio/x-wav')return chars(0,4)==='RIFF'&&chars(8,4)==='WAVE';
 if(mime==='audio/mpeg')return chars(0,3)==='ID3'||(bytes[0]===0xff&&(bytes[1]&0xe0)===0xe0);
 return false;
}
function byteRange(range,size){
 if(!range)return null;
 const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2]))return false;
 let start,end;
 if(!m[1]){const last=Number(m[2]);if(!Number.isSafeInteger(last)||last<=0)return false;start=Math.max(0,size-last);end=size-1}
 else{start=Number(m[1]);end=m[2]?Math.min(size-1,Number(m[2])):size-1}
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return false;
 return {offset:start,length:end-start+1,end};
}
async function route(request,env,ctx){
 const url=new URL(request.url),path=url.pathname,method=request.method;
 if(method==='GET'&&path==='/')return new Response(PAGE,{headers:{...headers,'content-type':'text/html; charset=utf-8','content-security-policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'"}});
 if(method==='GET'&&path==='/app.js')return new Response(APP,{headers:{...headers,'content-type':'application/javascript; charset=utf-8'}});
 if(method==='GET'&&path==='/style.css')return new Response(CSS,{headers:{...headers,'content-type':'text/css; charset=utf-8'}});
 if(method==='GET'&&path==='/manifest.webmanifest')return new Response(MANIFEST,{headers:{...headers,'content-type':'application/manifest+json'}});
 if(method==='GET'&&path==='/sw.js')return new Response(SW,{headers:{...headers,'content-type':'application/javascript; charset=utf-8','service-worker-allowed':'/'}});
 if(method==='GET'&&path.endsWith('.png')&&typeof ICONS!=='undefined'&&Object.hasOwn(ICONS,path))return new Response(Uint8Array.from(atob(ICONS[path]),c=>c.charCodeAt(0)),{headers:{...headers,'content-type':'image/png'}});
 if(!path.startsWith('/api/'))return fail('Not found',404);
 if(method!=='GET'&&method!=='POST'&&!(method==='HEAD'&&(path.startsWith('/api/audio/')||path.startsWith('/api/avatar/')||path.startsWith('/api/attachment/'))))return fail('Method not allowed',405);
 if(method==='POST'&&(request.headers.get('origin')!==url.origin||request.headers.get('sec-fetch-site')==='cross-site'))return fail('Request origin not allowed',403);
 const db=env.DB;
 if(!db)return fail('Database is temporarily unavailable.',503);
 const emailAuth=await unauthEmail(request,env,url,ctx);if(emailAuth)return emailAuth;
 const authResponse=await handleAuth(request,env,url);if(authResponse)return authResponse;
 const auth=await authSession(db,request),id=auth?.id;
 if(id&&path==='/api/updates'&&ctx?.waitUntil)ctx.waitUntil(cleanupTemporary(env));
 if(!id){
   if(path==='/api/me'&&method==='GET'){
     const legacyId=trustedLegacy(env,request);
     if(legacyId){const legacy=await getProfile(db,legacyId),c=await db.prepare('SELECT 1 FROM credentials WHERE profile_id=?').bind(legacyId).first();
       if(legacy&&!c)return json({legacy:{...publicProfile(legacy),email:request.headers.get('oai-authenticated-user-email')||''}});
     }
   }
   return fail('Please sign in to DevChat.',401);
 }
 if(await suspended(db,id))return fail('This account is suspended.',403);
 const media=devchatMedia(env,id);
 if(path==='/api/media-usage'&&method==='GET')return json(await mediaUsage(env,id));
 const me=await getProfile(db,id);
 if(path==='/api/me'&&method==='GET')return json({profile:await ownProfile(db,id),serverTime:Date.now()});
 if(path==='/api/presence'&&method==='POST'){
   const now=Date.now(),cutoff=now-20000;
   // Authenticated session only; ignore any client-supplied identity or timestamps.
   // Throttle writes so frequent foreground requests cannot update presence constantly.
   await db.batch([db.prepare('UPDATE sessions SET last_active=? WHERE token_hash=? AND profile_id=? AND last_active<=?').bind(now,auth.hash,id,cutoff),db.prepare('UPDATE profiles SET last_seen=? WHERE id=? AND last_seen<=?').bind(now,id,cutoff)]);
   return json({ok:true,serverTime:now});
 }
 if(path==='/api/profile/view'&&method==='GET'){
   const p=await byUsername(db,clean(url.searchParams.get('handle'),24).toLowerCase());
   if(!p||await suspended(db,p.id))return fail('Profile not found.',404);
   return json({profile:await viewedProfile(db,p,id)});
 }
 if(path==='/api/profile'&&method==='POST'){
   const b=await input(request),name=clean(b.name,60),email=privateEmail(b.email);
   if(!me||!name||!email)return fail('Enter your display name and a valid email.');
   if(b.handle!==me.handle)return fail('Your username cannot be changed in this version.');
   const before=await ownProfile(db,id);
   for(const [key,max] of [['about',160],['developer_role',80],['skills',160]])if(Object.hasOwn(b,key)&&(typeof b[key]!=='string'||b[key].length>max))return fail('Profile details are too long or invalid.');
   if(Object.hasOwn(b,'share_presence')&&typeof b.share_presence!=='boolean')return fail('Invalid presence setting.');
   const about=Object.hasOwn(b,'about')?clean(b.about,160):before.about,role=Object.hasOwn(b,'developer_role')?clean(b.developer_role,80):before.developer_role,skills=Object.hasOwn(b,'skills')?clean(b.skills,160):before.skills,share=Object.hasOwn(b,'share_presence')?Number(b.share_presence):before.share_presence;
   if(before.email!==email){
     if(!await limit(db,'email-change:'+id,8,3600000))return fail('Too many attempts. Try again later.',429);
     const c=await db.prepare('SELECT salt,verifier FROM credentials WHERE profile_id=?').bind(id).first();
     if(!c||!passwordOk(b.current_password)||typeof env.DEVCHAT_AUTH_PEPPER!=='string'||!equal(await verifier(b.current_password,c.salt,env.DEVCHAT_AUTH_PEPPER),c.verifier))return fail('Enter your current password to change your email.',403);
   }
   const statements=[db.prepare('UPDATE profiles SET name=?,email_verified=CASE WHEN email=? THEN email_verified ELSE 0 END,email=?,about=?,developer_role=?,skills=?,share_presence=? WHERE id=?').bind(name,email,email,about,role,skills,share,id)];
   if(b.preferences){
     const prefs={};
     for(const key of ['privateProfile','hideSeen','hideOnline','muteGroups','muteDirect','dnd','mentionsOnly','silent'])prefs[key]=b.preferences[key]===true;
     statements.push(db.prepare('UPDATE profiles SET preferences=?,directory=CASE WHEN ? THEN 0 ELSE directory END WHERE id=?').bind(JSON.stringify(prefs),Number(prefs.privateProfile),id));
   }
   if(b.details){
     const details=fields(b.details,profileFields);
     if(details.github&&!validLink(details.github,true)||details.portfolio&&!validLink(details.portfolio)||details.availability&&!availability.includes(details.availability))return fail('Check availability and HTTPS links.');
     statements.push(db.prepare("UPDATE profiles SET details=json_patch(?,json_object('username',json_extract(details,'$.username'))),directory=?,share_reads=? WHERE id=?").bind(JSON.stringify(details),Number(b.directory===true&&!b.preferences?.privateProfile),Number(b.share_reads!==false),id));
   }
   if(before.email!==email)statements.push(db.prepare('DELETE FROM email_tokens WHERE profile_id=?').bind(id));
   try{await db.batch(statements)}catch(e){
     if(/duplicate email/i.test(e.message))return fail('This email is already in use.',409);
     throw e;
   }
   return json({profile:await ownProfile(db,id)});
 }
 if(!me)return fail('Create your DevChat profile first.',403);
 if(path==='/api/message'&&method==='POST')return messageAction(db,id,me,await input(request));
 if(path==='/api/username'&&method==='POST'){
   const b=await input(request),username=clean(b.username,26).toLowerCase().replace(/^@/,'');
   if(!validHandle(username)||/^dev_[0-9a-f]{16}$/.test(username))return fail('Use 3–24 letters, numbers or underscores.');
   if(!await limit(db,'username:'+id,10,3600000))return fail('Try again later.',429);
   const changed=await db.prepare(`UPDATE profiles SET details=json_set(details,'$.username',?) WHERE id=?
     AND NOT EXISTS (SELECT 1 FROM profiles WHERE id<>? AND (handle=? OR json_extract(details,'$.username')=?))
     RETURNING id`).bind(username,id,id,username,username).first();
   if(!changed)return fail('That username is taken.',409);
   return json({profile:await ownProfile(db,id)});
 }
 const community=await communityRoute(request,env,url,auth,me);if(community)return community;
 const extraEmail=await emailRoutes(request,env,url,id);if(extraEmail)return extraEmail;
 if(path.startsWith('/api/phone')){const phone=await phoneRoute(request,env,url,auth);if(phone)return phone}
 const moderation=await moderationRoutes(request,env,url,id);if(moderation)return moderation;
 const push=await pushRoutes(request,env,url,auth,me);if(push)return push;
 const call=await callRoutes(request,env,url,id,ctx);if(call)return call;

 if(path==='/api/avatar'&&method==='POST'){
   const old=await db.prepare('SELECT avatar_key FROM profiles WHERE id=?').bind(id).first();
   if(url.searchParams.get('remove')==='1'){
     await db.prepare('UPDATE profiles SET avatar_key=NULL,avatar_version=0 WHERE id=?').bind(id).run();
     if(old?.avatar_key)try{await media.delete(old.avatar_key)}catch{}
     return json({profile:await ownProfile(db,id)});
   }
   if(!await limit(db,'avatar:'+id,12,3600000))return fail('Too many photo changes. Try again later.',429);
   if((request.headers.get('content-type')||'').split(';')[0]!=='image/jpeg')return fail('Use a JPEG profile photo.');
   let bytes;try{bytes=await boundedBytes(request,512*1024)}catch{return fail('Profile photo must be under 512 KB.',413)}
   if(bytes.length<32||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail('This is not a valid JPEG photo.');
   const key=await media.key('avatar'),version=Date.now();
   await media.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});
   try{await db.prepare('UPDATE profiles SET avatar_key=?,avatar_version=? WHERE id=?').bind(key,version,id).run()}catch(e){try{await media.delete(key)}catch{}throw e}
   if(old?.avatar_key)try{await media.delete(old.avatar_key)}catch{}
   return json({profile:await ownProfile(db,id)});
 }
 if(path.startsWith('/api/avatar/')&&(method==='GET'||method==='HEAD')){
   const handle=clean(decodeURIComponent(path.slice('/api/avatar/'.length)),24);
   if(!validHandle(handle))return fail('Photo not found.',404);
   const p=await db.prepare('SELECT avatar_key FROM profiles WHERE handle=?').bind(handle).first();if(!p?.avatar_key)return fail('Photo not found.',404);
   const object=method==='HEAD'?await media.head(p.avatar_key):await media.get(p.avatar_key);
   if(!object)return fail('Photo not found.',404);
   return new Response(method==='HEAD'?null:object.body,{headers:{...headers,'content-type':'image/jpeg','content-length':String(object.size),'content-disposition':'inline'}});
 }
 if(path==='/api/search'&&method==='GET'){
   if(!await limit(db,'search:'+id,100,60000))return fail('Please wait before searching again.',429);
   const q=clean(url.searchParams.get('q'),25).toLowerCase().replace(/^@/,'');
   if(!validHandle(q))return json({results:[]});
   const person=await byUsername(db,q);
   if(!person||await suspended(db,person.id))return json({results:[]});
   const profile=await viewedProfile(db,person,id);
   if(q!==person.handle&&profile.details.username!==q)return json({results:[]});
   return json({results:[profile]});
 }
 if(path==='/api/chats'&&method==='GET'){
   const now=Date.now();
   const rows=(await db.prepare(`WITH viewer AS (SELECT ? AS id,? AS now), mine AS (SELECT *,CASE WHEN sender=? THEN recipient ELSE sender END AS peer FROM messages WHERE sender=? OR recipient=?), latest AS (SELECT peer,MAX(id) AS mid FROM mine GROUP BY peer) SELECT m.id AS latest,p.handle,p.name,p.last_seen,p.avatar_version,p.preferences,json_extract(p.details,'$.username') username,
   (SELECT read_id FROM receipts WHERE owner=p.id AND peer=v.id AND p.share_reads=1) seen,
   (SELECT delivered FROM receipts WHERE owner=p.id AND peer=v.id) delivered,CASE WHEN (p.share_presence=1 OR p.id=v.id) AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=v.id AND b.peer=p.id) OR (b.owner=p.id AND b.peer=v.id)) AND NOT EXISTS(SELECT 1 FROM suspensions sp WHERE sp.profile_id=p.id) THEN 1 ELSE 0 END AS presence_visible,EXISTS(SELECT 1 FROM sessions s WHERE s.profile_id=p.id AND s.expires_at>v.now AND s.last_active>v.now-75000) AS active,m.body,m.kind,m.audio_duration_ms,m.attachment_name,m.created_at,m.sender=? AS outgoing,(SELECT COUNT(*) FROM mine mi WHERE mi.peer=l.peer AND mi.recipient=? AND mi.sender<>? AND mi.id>COALESCE(r.read_id,0)) AS unread FROM latest l JOIN mine m ON m.id=l.mid JOIN profiles p ON p.id=l.peer CROSS JOIN viewer v LEFT JOIN receipts r ON r.owner=? AND r.peer=l.peer ORDER BY m.id DESC LIMIT 100`).bind(id,now,id,id,id,id,id,id,id).all()).results;
   const groups=(await db.prepare(`SELECT g.id,g.name,g.photo_version,m.id AS latest,(SELECT COUNT(*) FROM group_members x WHERE x.group_id=g.id) AS member_count,m.body,m.kind,m.audio_duration_ms,m.attachment_name,m.created_at,m.sender=? AS outgoing,(SELECT COUNT(*) FROM group_messages n WHERE n.group_id=g.id AND n.sender<>? AND n.id>gm.read_id) AS unread FROM group_members gm JOIN dev_groups g ON g.id=gm.group_id LEFT JOIN group_messages m ON m.id=(SELECT MAX(id) FROM group_messages WHERE group_id=g.id) WHERE gm.profile_id=? ORDER BY COALESCE(m.created_at,g.created_at) DESC LIMIT 100`).bind(id,id,id).all()).results;
   const activeRows=(await db.prepare(`SELECT p.handle,a.peer,a.mode FROM activity a JOIN profiles p ON p.id=a.owner
     WHERE a.expires>? AND p.share_presence=1 AND a.owner<>? AND (a.peer=? OR EXISTS(SELECT 1 FROM group_members gm WHERE gm.group_id=substr(a.peer,7) AND gm.profile_id=a.owner))
     AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND peer=a.owner) OR (peer=? AND owner=a.owner)) LIMIT 100`).bind(now,id,me.handle,id,id).all()).results;
   const activity=new Map(activeRows.map(a=>a.peer===me.handle?[a.handle,a.mode+'…']:[a.peer,'@'+a.handle+' '+a.mode+'…']));
   const muted=new Set((await db.prepare('SELECT peer FROM chat_settings WHERE owner=? AND muted=1').bind(id).all()).results.map(x=>x.peer));
   return json({chats:[...rows.map(({presence_visible,active,preferences,seen,delivered,username,...p})=>{
     const pref=JSON.parse(preferences);
     const profile=publicProfile(p,presence_visible,active);if(username&&!pref.privateProfile&&presence_visible)profile.details.username=username;
     if(pref.hideSeen)profile.last_seen=null;if(pref.hideOnline)profile.online=null;
     return {...p,...profile,receipt:p.outgoing&&p.handle!==me.handle?(presence_visible&&me.share_reads&&seen>=p.latest?'Read':presence_visible&&delivered>=p.latest?'Delivered':'Sent'):null};
   }),...groups.map(g=>({...groupProfile(g,g.member_count),latest:g.latest,body:g.body,kind:g.kind,audio_duration_ms:g.audio_duration_ms,attachment_name:g.attachment_name,created_at:g.created_at,outgoing:g.outgoing,unread:g.unread}))].map(c=>({...c,muted:muted.has(c.handle),activity:activity.get(c.handle)})).sort((a,b)=>(b.created_at||0)-(a.created_at||0))});
 }
 if(path==='/api/thread'&&method==='GET')return threadPage(db,id,url,me);
 if(path==='/api/read'&&method==='POST'){
   const b=await input(request),group=groupId(b.peer);
   if(group){
     if(!await groupFor(db,id,group))return fail('Conversation not found.',404);
     const max=Number(b.last);if(!Number.isSafeInteger(max)||max<1)return fail('Invalid message.');
     const last=await db.prepare('SELECT MAX(id) AS id FROM group_messages WHERE group_id=? AND id<=?').bind(group,max).first();
     if(last?.id)await db.prepare('UPDATE group_members SET read_id=MAX(read_id,?) WHERE group_id=? AND profile_id=?').bind(last.id,group,id).run();
     return json({ok:true});
   }
   const p=await byHandle(db,clean(b.peer,24));if(!p)return fail('User not found.',404);
   const max=Number(b.last);if(!Number.isSafeInteger(max)||max<1)return fail('Invalid message.');
   const last=await db.prepare('SELECT MAX(id) AS id FROM messages WHERE sender=? AND recipient=? AND id<=?').bind(p.id,id,max).first();
   if(last?.id&&b.deliveredOnly===true){
     await db.prepare('INSERT INTO receipts(owner,peer,delivered) VALUES(?,?,?) ON CONFLICT(owner,peer) DO UPDATE SET delivered=MAX(delivered,excluded.delivered)').bind(id,p.id,last.id).run();
   }else if(last?.id)await db.prepare('INSERT INTO receipts(owner,peer,read_id) VALUES(?,?,?) ON CONFLICT(owner,peer) DO UPDATE SET read_id=MAX(read_id,excluded.read_id)').bind(id,p.id,last.id).run();
   return json({ok:true});
 }
 if(path==='/api/send'&&method==='POST')return sendMessage(db,env,ctx,id,await input(request));
 if(path==='/api/groups'&&method==='POST'){
   const b=await input(request),name=clean(b.name,60);
   if(!name||!Array.isArray(b.members))return fail('Enter a group name and members.');
   const handles=[...new Set(b.members.map(x=>clean(x,25).toLowerCase().replace(/^@/,'')))].filter(x=>x!==me.handle);
   if(handles.length>20||handles.some(h=>!validHandle(h)))return fail('Choose up to 20 members.');
   if(!await limit(db,'group-create:'+id,10,3600000))return fail('Too many groups created. Try again later.',429);
   const members=[];
   for(const h of handles){const p=await byHandle(db,h);if(!p)return fail('User @'+h+' not found.');if(await isBlocked(db,id,p.id))return fail('Cannot add @'+h+' to this group.');members.push(p.id)}
   const details=fields(b.details,projectFields);
   if(b.listed===true)details.listed=true;
   if(details.repository&&!validLink(details.repository))return fail('Enter an HTTPS repository URL.');
   const group=crypto.randomUUID(),now=Date.now();
   await db.batch([db.prepare('INSERT INTO dev_groups(id,name,owner,created_at,details) VALUES(?,?,?,?,?)').bind(group,name,id,now,JSON.stringify(details)),...[id,...members].map(member=>db.prepare('INSERT INTO group_members(group_id,profile_id,role) VALUES(?,?,?)').bind(group,member,member!==id&&b.viewer?'Viewer':'Contributor'))]);
   return json({peer:groupProfile({id:group,name},members.length+1)});
 }
 if(path==='/api/groups/leave'&&method==='POST'){
   const b=await input(request),group=groupId(b.peer);if(!group||!await groupFor(db,id,group))return fail('Conversation not found.',404);
   if((await groupFor(db,id,group)).owner===id)return fail('Transfer ownership before leaving.');
   await db.prepare('DELETE FROM group_members WHERE group_id=? AND profile_id=?').bind(group,id).run();
   return json({ok:true});
 }
 if(path==='/api/send-file'&&method==='POST'){
   const peer=url.searchParams.get('peer'),group=groupId(peer),p=group?null:await byHandle(db,clean(peer,24));
   if(group?!await groupFor(db,id,group):!p)return fail('Conversation not found.',404);
   if(group&&(await roomFor(db,id,peer)).locked)return fail('Read-only project.',403);
   if(p&&(await isBlocked(db,id,p.id)||await suspended(db,p.id)))return fail('Messaging is unavailable for this conversation.',403);
   const clientId=clean(url.searchParams.get('client_id'),80),name=safeFileName(url.searchParams.get('name')),mime=attachmentMime((request.headers.get('content-type')||'').split(';')[0].toLowerCase());
   if(!/^[a-z0-9-]{10,80}$/i.test(clientId))return fail('Invalid upload ID.');
   const table=group?'group_messages':'messages',target=group?'group_id':'recipient',targetId=group||p.id;
   const lookup=()=>db.prepare('SELECT id,'+target+' AS target,kind,attachment_key FROM '+table+' WHERE sender=? AND client_id=?').bind(id,clientId).first();
   const existing=await lookup();if(existing)return existing.target===targetId&&existing.kind==='file'?json({ok:true,id:existing.id}):fail('Upload ID already used.',409);
   if(!await limit(db,'file-send:'+id,12,60000))return fail('Too many uploads. Try again in a minute.',429);
   if(media.mediaMode==='d1'&&!await limit(db,'free-media:'+id,80,86400000))return fail('Free media daily upload allowance reached. Try again tomorrow.',429);
   let bytes;try{bytes=await boundedBytes(request,media.maxFileBytes)}catch{return fail('Choose a file no larger than '+Math.floor(media.maxFileBytes/1024)+' KiB.',413)}
   if(!bytes.length)return fail('Choose a non-empty file.');
   const key=await media.key('attachment');
   await media.put(key,bytes,{httpMetadata:{contentType:mime}});
   try{await db.prepare('INSERT INTO '+table+'(sender,'+target+',body,kind,created_at,client_id,attachment_key,attachment_name,attachment_mime,attachment_size) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(sender,client_id) DO NOTHING').bind(id,targetId,name,'file',Date.now(),clientId,key,name,mime,bytes.length).run()}catch(e){try{await media.delete(key)}catch{}throw e}
   const saved=await lookup();if(saved?.attachment_key!==key)try{await media.delete(key)}catch{}
   if(!saved||saved.target!==targetId||saved.kind!=='file')return fail('Upload ID already used.',409);
   if(saved.attachment_key===key)await notifyConversation(env,ctx,group,p?.id,id);return json({ok:true,id:saved.id});
 }
 if(path.startsWith('/api/attachment/')&&(method==='GET'||method==='HEAD')){
   const match=/^\/api\/attachment\/(direct|group)\/(\d+)$/.exec(path);if(!match)return fail('File not found.',404);
   const mid=Number(match[2]);if(!Number.isSafeInteger(mid)||mid<1)return fail('File not found.',404);
   const m=match[1]==='group'?await db.prepare("SELECT m.attachment_key,m.attachment_mime,m.attachment_name,m.attachment_size FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id WHERE m.id=? AND m.kind='file' AND gm.profile_id=?").bind(mid,id).first():await db.prepare("SELECT attachment_key,attachment_mime,attachment_name,attachment_size FROM messages WHERE id=? AND kind='file' AND (sender=? OR recipient=?)").bind(mid,id,id).first();
   if(!m?.attachment_key)return fail('File not found.',404);
   const mime=attachmentMime(m.attachment_mime),inline=mime.startsWith('image/')&&url.searchParams.get('preview')==='1';
   const obj=method==='HEAD'?await media.head(m.attachment_key):await media.get(m.attachment_key);
   if(!obj)return fail('File not found.',404);
   return new Response(method==='HEAD'?null:obj.body,{headers:{...headers,'content-type':inline?mime:'application/octet-stream','content-security-policy':"default-src 'none'; sandbox",'content-length':String(m.attachment_size),'content-disposition':inline?'inline':"attachment; filename*=UTF-8''"+encodeURIComponent(safeFileName(m.attachment_name))}});
 }
 if(path==='/api/send-voice'&&method==='POST'){
   const peer=url.searchParams.get('peer'),group=groupId(peer),p=group?null:await byHandle(db,clean(peer,24));
   const clientId=clean(url.searchParams.get('client_id'),80),duration=Number(url.searchParams.get('duration_ms'));
   const mime=(request.headers.get('content-type')||'').split(';')[0].trim().toLowerCase();
   if(group?!await groupFor(db,id,group):!p)return fail('Conversation not found.',404);
   if(group&&(await roomFor(db,id,peer)).locked)return fail('Read-only project.',403);
   if(!/^[a-z0-9-]{10,80}$/i.test(clientId)||!Number.isInteger(duration)||duration<200||duration>media.maxVoiceDurationMs+500||!audioMimes.has(mime))return fail('Record a supported audio note no longer than '+(media.maxVoiceDurationMs/1000)+' seconds.');
   const table=group?'group_messages':'messages',target=group?'group_id':'recipient',targetId=group||p.id;
   const lookup=()=>db.prepare('SELECT id,'+target+' AS target,kind,audio_key FROM '+table+' WHERE sender=? AND client_id=?').bind(id,clientId).first();
   const existing=await lookup();
   if(existing)return existing.target===targetId&&existing.kind==='voice'?json({ok:true,id:existing.id}):fail('This upload ID has already been used.',409);
   if(p&&(await isBlocked(db,id,p.id)||await suspended(db,p.id)))return fail('Messaging is unavailable for this conversation.',403);
   const rate=await db.prepare("SELECT COUNT(*) AS n,SUM(CASE WHEN kind='voice' THEN 1 ELSE 0 END) AS voice FROM "+table+" WHERE sender=? AND created_at>?").bind(id,Date.now()-60000).first();
   if(rate.n>=40||Number(rate.voice)>=8)return fail('You are sending messages too quickly. Please wait a minute.',429);
   if(media.mediaMode==='d1'&&!await limit(db,'free-media:'+id,80,86400000))return fail('Free media daily upload allowance reached. Try again tomorrow.',429);
   let bytes;try{bytes=await boundedBytes(request,media.maxAudioBytes)}catch(e){if(e.message==='audio_too_large')return fail('Voice note is too large. Maximum '+Math.floor(media.maxAudioBytes/1024)+' KiB.',413);throw e}
   if(!validAudio(bytes,mime))return fail('That recording is empty or is not a supported audio file.');
   const reply=Number(url.searchParams.get('reply')||0);
   const ref=reply?await reference(db,await roomFor(db,id,peer),{reply,start:Number(url.searchParams.get('start')||0),end:Number(url.searchParams.get('end')||0)}):{};
   const key=await media.key('voice');
   await media.put(key,bytes,{httpMetadata:{contentType:mime}});
   try{
     await db.prepare("INSERT INTO "+table+"(sender,"+target+",body,created_at,client_id,kind,audio_key,audio_mime,audio_duration_ms,audio_size,reply,info) VALUES(?,?,?,?,?,'voice',?,?,?,?,?,?) ON CONFLICT(sender,client_id) DO NOTHING").bind(id,targetId,'Voice message',Date.now(),clientId,key,mime,duration,bytes.byteLength,reply||null,JSON.stringify(ref)).run();
   }catch(error){try{await media.delete(key)}catch{}throw error}
   const stored=await lookup();
   if(stored?.audio_key!==key)try{await media.delete(key)}catch{}
   if(!stored||stored.target!==targetId||stored.kind!=='voice')return fail('This upload ID has already been used.',409);
   if(stored.audio_key===key)await notifyConversation(env,ctx,group,p?.id,id);return json({ok:true,id:stored.id});
 }
 if(path.startsWith('/api/audio/')&&(method==='GET'||method==='HEAD')){
   const group=path.startsWith('/api/audio/group/'),messageId=Number(path.slice(group?'/api/audio/group/'.length:'/api/audio/'.length));if(!Number.isSafeInteger(messageId)||messageId<1)return fail('Voice note not found.',404);
   const m=group?await db.prepare("SELECT m.audio_key,m.audio_mime,m.audio_size FROM group_messages m JOIN group_members gm ON gm.group_id=m.group_id WHERE m.id=? AND m.kind='voice' AND gm.profile_id=?").bind(messageId,id).first():await db.prepare("SELECT audio_key,audio_mime,audio_size FROM messages WHERE id=? AND kind='voice' AND (sender=? OR recipient=?)").bind(messageId,id,id).first();
   if(!m||!m.audio_key||!audioMimes.has(m.audio_mime))return fail('Voice note not found.',404);
   const range=byteRange(request.headers.get('range'),m.audio_size),responseHeaders={...headers,'content-type':m.audio_mime,'accept-ranges':'bytes','content-disposition':'inline'};
   if(range===false)return new Response(null,{status:416,headers:{...responseHeaders,'content-range':'bytes */'+m.audio_size}});
   if(range){responseHeaders['content-range']='bytes '+range.offset+'-'+range.end+'/'+m.audio_size;responseHeaders['content-length']=String(range.length)}
   else responseHeaders['content-length']=String(m.audio_size);
   if(method==='HEAD'){const object=await media.head(m.audio_key);if(!object)return fail('Voice note not found.',404);return new Response(null,{status:range?206:200,headers:responseHeaders})}
   const object=await media.get(m.audio_key,range?{range:{offset:range.offset,length:range.length}}:undefined);
   if(!object)return fail('Voice note not found.',404);
   return new Response(object.body,{status:range?206:200,headers:responseHeaders});
 }
 if(path==='/api/block'&&method==='POST'){
   const b=await input(request),p=await byHandle(db,clean(b.peer,24));
   if(!p||p.id===id)return fail('Cannot block this user.');
   if(b.block===true)await db.batch([db.prepare('INSERT OR IGNORE INTO blocks(owner,peer) VALUES(?,?)').bind(id,p.id),db.prepare('DELETE FROM connections WHERE (sender=? AND target=?) OR (sender=? AND target=?)').bind(id,p.id,p.id,id)]);
   else if(b.block===false)await db.prepare('DELETE FROM blocks WHERE owner=? AND peer=?').bind(id,p.id).run();else return fail('Invalid action.');
   return json({ok:true});
 }
 return fail('Not found',404);
}
export default {async fetch(request,env,ctx){try{return await route(request,env,ctx)}catch(e){if(e.message==='personal_media_full')return fail('Your media allowance is full. You can still send text and code.',507);if(e.message==='media_capacity_reached')return fail('Free media storage is full. Text messages still work. Contact the app administrator.',507);if(e.message==='media_size_exceeded')return fail('This media file exceeds the free storage limit (512 KB).',413);if(e.message==='bad_input')return fail('Invalid request.');if(e.message==='audio_too_large')return fail('Voice notes must be less than 6 MB.',413);if(e.message==='bad_audio')return fail('No audio recording was provided.');console.error('DevChat request failed',e.message);return fail('Something went wrong. Please try again.',500)}}};
