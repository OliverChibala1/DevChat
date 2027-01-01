function fields(source,spec){
 const result={};
 for(const [key,n] of Object.entries(spec)){
   const v=source?.[key]??'';
   if(typeof v!=='string'||v.length>n)throw Error('bad_input');
   result[key]=v.trim();
 }
 return result;
}
function validLink(link,github=false){
 try{const u=new URL(link);return u.protocol==='https:'&&!u.username&&!u.password&&(!github||u.hostname==='github.com')}catch{return false}
}
async function roomFor(db,id,peer){
 const group=groupId(peer);
 if(group){
   const g=await groupFor(db,id,group);if(!g)return null;
   return {group,g,admin:g.owner===id||g.role==='Administrator',locked:g.owner!==id&&g.role==='Viewer',table:'group_messages',scope:1,where:'m.group_id=?',args:[group]};
 }
 const p=await byHandle(db,clean(peer,24));if(!p)return null;
 return {p,locked:await isBlocked(db,id,p.id)||await suspended(db,p.id),table:'messages',scope:0,
   where:'((m.sender=? AND m.recipient=?) OR (m.recipient=? AND m.sender=?))',args:[id,p.id,id,p.id]};
}
function inRoom(db,r,mid){
 if(!Number.isSafeInteger(mid)||mid<1)return null;
 return db.prepare('SELECT m.* FROM '+r.table+' m WHERE m.id=? AND '+r.where).bind(mid,...r.args).first();
}
async function reference(db,r,b){
 if(!b.reply&&!b.start&&!b.end)return {};
 const parent=await inRoom(db,r,b.reply);
 if(!parent||parent.kind==='deleted')throw Error('bad_input');
 const end=b.end||b.start;
 if(b.start||end){
   if(parent.kind!=='code'||!Number.isInteger(b.start)||!Number.isInteger(end)||b.start<1||end<b.start||end>parent.body.split('\n').length)throw Error('bad_input');
   return {start:b.start,end};
 }
 return {};
}
function messageColumns(scope){
 return `m.id,m.body,m.kind,m.audio_duration_ms,m.attachment_name,m.attachment_mime,m.attachment_size,m.created_at,
 m.sender=? AS outgoing,p.name AS sender_name,p.handle AS author,m.info,m.reply,m.edited,m.pinned,m.state,m.accepted,
 (SELECT json_group_array(json_object('who',u.handle,'emoji',f.emoji,'vote',f.vote))
 FROM message_flags f JOIN profiles u ON u.id=f.owner WHERE f.scope=${scope} AND f.mid=m.id) AS flags`;
}
function expandMessage(row){return {...row,info:JSON.parse(row.info),flags:row.kind==='deleted'?[]:JSON.parse(row.flags)}}
async function threadPage(db,id,url,me){
 const peer=url.searchParams.get('peer'),r=await roomFor(db,id,peer);
 if(!r)return fail('Conversation not found.',404);
 const num=k=>Number(url.searchParams.get(k)||0);
 const first=num('first'),before=num('before'),after=num('after'),since=num('since'),mid=num('id'),discussion=num('discussion');
 if(![first,before,after,since,mid,discussion].every(x=>Number.isSafeInteger(x)&&x>=0))return fail('Invalid cursor.');
 const cursor=(await db.prepare('SELECT COALESCE(MAX(seq),0) AS n FROM message_changes').bind().first()).n;
 const base='SELECT '+messageColumns(r.scope)+' FROM '+r.table+' m JOIN profiles p ON p.id=m.sender WHERE '+r.where;
 const rows=async(suffix,...args)=>(await db.prepare(base+suffix).bind(id,...r.args,...args).all()).results.map(expandMessage);
 if(mid)return json({messages:await rows(' AND m.id=?',mid)});
 if(discussion)return json({messages:await rows(' AND (m.id=? OR m.reply=?) ORDER BY m.id DESC LIMIT 100',discussion,discussion)});
 const delta=url.searchParams.has('after');
 let messages=delta?await rows(' AND m.id>? ORDER BY m.id LIMIT 100',after):
   before?await rows(' AND m.id<? ORDER BY m.id DESC LIMIT 100',before):await rows(' ORDER BY m.id DESC LIMIT 100');
 const more=messages.length===100;
 if(!delta)messages.reverse();
 // Changes and newly appended messages use separate cursors. Capture the high
 // water mark before reading rows so concurrent edits are replayed next time.
 let next=cursor;
 if(delta&&cursor>since){
   const changes=await rows(' AND m.id BETWEEN ? AND ? AND m.id IN (SELECT mid FROM message_changes WHERE scope=? AND seq>?) ORDER BY m.id LIMIT 101',first,after,r.scope,since);
   if(changes.length>100)return json({reset:true});
   messages.push(...changes);
 }
 const data={messages,more,cursor:next,blocked:false,unavailable:!!r.locked};
 if(r.group){
   const members=(await db.prepare('SELECT p.handle,p.name,p.avatar_version,CASE WHEN p.id=? THEN \'Owner\' ELSE m.role END AS role FROM group_members m JOIN profiles p ON p.id=m.profile_id WHERE m.group_id=? ORDER BY p.handle').bind(r.g.owner,r.group).all()).results;
   data.peer={...groupProfile(r.g,members.length),members,is_owner:r.g.owner===id,admin:r.admin,details:JSON.parse(r.g.details)};
   data.read=r.g.read_id;
 }else{
   data.peer=await viewedProfile(db,r.p,id);
   data.blocked=!!await db.prepare('SELECT 1 FROM blocks WHERE owner=? AND peer=?').bind(id,r.p.id).first();
   const a=await db.prepare('SELECT (SELECT read_id FROM receipts WHERE owner=? AND peer=?) AS mine,read_id,delivered FROM (SELECT 1) LEFT JOIN receipts ON owner=? AND peer=?').bind(id,r.p.id,r.p.id,id).first();
   data.read=a.mine||0;
   if(!r.locked&&id!==r.p.id){data.delivered=a.delivered||0;if(me.share_reads&&r.p.share_reads)data.seen=a.read_id||0}
 }
 if(!r.locked)data.activity=(await db.prepare(`SELECT p.handle,a.mode FROM activity a JOIN profiles p ON p.id=a.owner WHERE a.peer=? AND a.expires>? AND a.owner<>? AND p.share_presence=1 AND ${r.group?'a.owner IN (SELECT profile_id FROM group_members WHERE group_id=?)':'a.owner=?'} LIMIT 3`).bind(r.group?peer:me.handle,Date.now(),id,r.group||r.p.id).all()).results;
 return json(data);
}
async function sendMessage(db,env,ctx,id,b){
 const r=await roomFor(db,id,b.peer);
 if(!r)return fail('Conversation not found.',404);
 if(r.locked)return fail('Messaging is unavailable for this conversation.',403);
 const kind=b.kind||'text',client=clean(b.client_id,80);
 if(typeof kind!=='string'||kind!=='text'&&!Object.hasOwn(cardStates,kind))return fail('Unknown card.');
 const body=typeof b.body==='string'?(kind==='code'?b.body:b.body.trim()):'';
 if(!body.trim()||body.length>4000||!/^[a-z0-9-]{10,80}$/i.test(client))return fail('Messages must contain 1–4,000 characters.');
 const target=r.group?'group_id':'recipient',to=r.group||r.p.id;
 const lookup=()=>db.prepare('SELECT id,kind,'+target+' AS dest FROM '+r.table+' WHERE sender=? AND client_id=?').bind(id,client).first();
 const prior=await lookup();
 if(prior)return prior.dest===to&&prior.kind===kind?json({ok:true,id:prior.id}):fail('Message ID already used.',409);
 const info=await reference(db,r,b),raw=b.info||{};
 if(kind==='code'){
   Object.assign(info,fields(raw,{title:100,language:30}));
   info.language||='Plain text';
   if(!Object.hasOwn(languages,info.language))return fail('Choose a supported language.');
   if(raw.revision){
     const parent=await inRoom(db,r,b.reply);
     if(parent?.kind!=='code'||JSON.parse(parent.info).revision)return fail('Select the original snippet.');
     info.revision=true;
   }
 }else if(kind!=='text'){
   if(body.length>160)return fail('Use a shorter title.');
   Object.assign(info,fields(raw,{description:1000,tags:160,expected:500,actual:500,steps:800,language:40,related:1000,priority:20,assignee:24,due:10,url:240}));
   if(info.priority&&!['Low','Normal','High','Critical'].includes(info.priority))return fail('Invalid priority.');
   if(info.due&&(!/^\d{4}-\d\d-\d\d$/.test(info.due)||!Number.isFinite(Date.parse(info.due))))return fail('Invalid due date.');
   if(info.assignee){
     const a=await byHandle(db,info.assignee);
     if(!a||(r.group?!await groupFor(db,a.id,r.group):![r.p.id,id].includes(a.id)))return fail('Choose a member of this conversation.');
   }
   if(kind==='poll'){
     if(!Array.isArray(raw.options)||raw.options.length<2||raw.options.length>10||raw.options.some(x=>!clean(x,100)||x.length>100)||new Set(raw.options).size!==raw.options.length)return fail('Enter 2–10 different options.');
     if(info.due&&Date.parse(info.due)+86400000<=Date.now())return fail('Choose a future close date.');
     info.options=raw.options;
   }
   if(kind==='repository'&&(!validLink(info.url,true)||new URL(info.url).pathname.split('/').filter(Boolean).length<2))return fail('Enter a GitHub repository URL.');
   if(kind==='announcement'&&!r.admin)return fail('Only project administrators can announce.',403);
   if(kind==='invitation'){
     const g=await groupFor(db,id,groupId(raw.team)||'');
     if(r.group||r.p.id===id||!g||g.owner!==id||body!==g.name)return fail('Choose a project you own.',403);
     info.team=raw.team;Object.assign(info,JSON.parse(g.details));
   }
 }
 if(!await limit(db,'chat-send:'+id,r.group?50:40,60000))return fail('Sending too quickly.',429);
 await db.prepare('INSERT INTO '+r.table+'(sender,'+target+',body,kind,created_at,client_id,info,reply,state) VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(sender,client_id) DO NOTHING').bind(id,to,body,kind,Date.now(),client,JSON.stringify(info),b.reply||null,cardStates[kind]?.[0]||null).run();
 const saved=await lookup();
 if(!saved||saved.dest!==to||saved.kind!==kind)return fail('Message ID already used.',409);
 await notifyConversation(env,ctx,r.group,r.p?.id,id,body);return json({ok:true,id:saved.id});
}
async function messageAction(db,id,me,b){
 const r=await roomFor(db,id,b.peer);
 if(!r)return fail('Conversation not found.',404);
 if(b.action==='mute'){
   await db.prepare('INSERT OR REPLACE INTO chat_settings VALUES(?,?,?)').bind(id,b.peer,Number(!!b.value)).run();return json({ok:true});
 }
 if(r.locked)return fail('This conversation is read only.',403);
 if(b.action==='activity'){
   if(!['typing','recording',''].includes(b.value))return fail('Invalid activity.');
   if(me.share_presence&&!JSON.parse(me.preferences).hideOnline)await db.prepare('INSERT OR REPLACE INTO activity VALUES(?,?,?,?)').bind(id,b.peer,b.value,b.value?Date.now()+6500:0).run();
   return json({ok:true});
 }
 const m=await inRoom(db,r,b.id);
 if(!m||m.kind==='deleted')return fail('Message unavailable.',404);
 const info=JSON.parse(m.info),own=m.sender===id,manage=own||r.admin;
 const update=(sql,...args)=>db.prepare('UPDATE '+r.table+' SET '+sql+" WHERE id=? AND kind<>'deleted'").bind(...args,m.id);
 const writes=[];
 switch(b.action){
 case 'edit':
   if(!own||m.kind!=='text'||!clean(b.value,4000)||b.value.length>4000||m.accepted||await db.prepare('SELECT 1 FROM '+r.table+' WHERE accepted=?').bind(m.id).first())return fail('Cannot edit this message.',403);
   writes.push(update('body=?,edited=?',b.value.trim(),Date.now()));break;
 case 'delete':
   if(!own||Date.now()-m.created_at>900000||m.accepted||await db.prepare('SELECT 1 FROM '+r.table+' WHERE accepted=? OR (reply=? AND kind=\'code\')').bind(m.id,m.id).first())return fail('Cannot remove this message.',403);
   writes.push(update("body='Message deleted',kind='deleted',info='{}',state=NULL,pinned=0,attachment_name=NULL,attachment_mime=NULL,attachment_size=0,audio_duration_ms=0"));break;
 case 'pin':writes.push(update('pinned=?',Number(!!b.value)));break;
 case 'react':
 case 'vote':{
   const vote=b.action==='vote',col=vote?'vote':'emoji';
   if(vote?(m.kind!=='poll'||!Number.isInteger(b.value)||!info.options[b.value]||info.due&&Date.parse(info.due)+86400000<=Date.now()):!['',...reactions].includes(b.value))return fail('Invalid choice or closed poll.');
   writes.push(db.prepare('INSERT INTO message_flags(scope,mid,owner,'+col+') VALUES(?,?,?,?) ON CONFLICT(scope,mid,owner) DO UPDATE SET '+col+'=excluded.'+col).bind(r.scope,m.id,id,b.value));break;
 }
 case 'state':
   if(!['code','question','task','bug','feature'].includes(m.kind)||!cardStates[m.kind].includes(b.value)||!(manage||(['task','bug'].includes(m.kind)&&info.assignee===me.handle)))return fail('Cannot change this status.',403);
   writes.push(update('state=?,accepted=NULL',b.value));break;
 case 'accept':{
   const reply=await inRoom(db,r,b.value);
   if(!manage||reply?.reply!==m.id||!(m.kind==='question'&&reply.kind==='text'||m.kind==='code'&&reply.kind==='code'&&JSON.parse(reply.info).revision))return fail('Choose a valid solution.',403);
   writes.push(update("state='Resolved',accepted=?",reply.id));break;
 }
 case 'invitation':{
   const group=groupId(info.team);
   if(r.group||own||m.kind!=='invitation'||m.state!=='Pending'||!['Accepted','Declined'].includes(b.value))return fail('Invitation unavailable.',403);
   if(b.value==='Accepted'){
     const g=await groupFor(db,m.sender,group);
     if(!g||g.owner!==m.sender||Date.now()-m.created_at>7*86400000||await teamFull(db,group))return fail('Invitation expired or project full.');
     writes.push(db.prepare('INSERT OR IGNORE INTO group_members(group_id,profile_id) VALUES(?,?)').bind(group,id));
   }
   writes.push(update('state=?',b.value));break;
 }
 default:return fail('Unknown action.');
 }
 writes.push(db.prepare('INSERT OR REPLACE INTO message_changes(scope,mid) VALUES(?,?)').bind(r.scope,m.id));
 await db.batch(writes);return json({ok:true});
}
