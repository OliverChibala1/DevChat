async function teamFull(db,team){
 return (await db.prepare('SELECT COUNT(*) n FROM group_members WHERE group_id=?').bind(team).first()).n>=21;
}
async function teamRoute(db,id,b){
 if(b.action==='join'){
   const invite=await db.prepare('SELECT i.team,i.creator FROM team_invites i JOIN dev_groups g ON i.team=g.id AND i.creator=g.owner WHERE token=? AND expires>?').bind(clean(b.token,80),Date.now()).first();
   if(!invite||await isBlocked(db,invite.creator,id)||await teamFull(db,invite.team))return fail('Invitation unavailable.');
   await db.prepare('INSERT OR IGNORE INTO group_members(group_id,profile_id) SELECT team,? FROM team_invites WHERE token=? AND expires>?').bind(id,b.token,Date.now()).run();
   return json({peer:'group:'+invite.team});
 }
 const group=groupId(b.peer),g=group&&await groupFor(db,id,group);
 if(!g||g.owner!==id&&g.role!=='Administrator')return fail('Administrator access required.',403);
 const owner=g.owner===id;
 if(b.action==='details'){
   const details=fields(b.details,projectFields);
   const listed=!!JSON.parse(g.details).listed;
   if(listed&&!owner)return fail('Only the owner can edit a listed project.',403);
   if(owner&&typeof b.listed==='boolean'?b.listed:listed)details.listed=true;
   if(details.repository&&!validLink(details.repository))return fail('Use an HTTPS repository URL.');
   await db.prepare('UPDATE dev_groups SET details=? WHERE id=?').bind(JSON.stringify(details),group).run();
   return json({ok:true});
 }
 if(owner&&['link','revoke'].includes(b.action)){
   await db.prepare('DELETE FROM team_invites WHERE team=?').bind(group).run();
   if(b.action==='revoke')return json({ok:true});
   const token=randomHex(24);
   await db.prepare('INSERT INTO team_invites VALUES(?,?,?,NULL,?)').bind(token,group,id,Date.now()+86400000).run();
   return json({token});
 }
 const p=await byUsername(db,clean(b.handle,24).toLowerCase());
 if(!p||p.id===g.owner||p.id===id)return fail('Choose a different member.');
 const member=await groupFor(db,p.id,group);
 if(!member&&b.action==='add'){
   if(await teamFull(db,group)||await isBlocked(db,id,p.id)||await suspended(db,p.id))return fail('Cannot add this developer.');
   await db.prepare('INSERT OR IGNORE INTO group_members(group_id,profile_id) VALUES(?,?)').bind(group,p.id).run();
 }else if(member&&b.action==='remove'&&(owner||member.role!=='Administrator')){
   await db.batch([
     db.prepare('DELETE FROM group_members WHERE group_id=? AND profile_id=?').bind(group,p.id),
     db.prepare('DELETE FROM team_invites WHERE team=?').bind(group),
     db.prepare("UPDATE messages SET state='Declined' WHERE kind='invitation' AND state='Pending' AND recipient=? AND json_extract(info,'$.team')=?").bind(p.id,b.peer)
   ]);
 }else if(member&&owner&&b.action==='role'&&['Administrator','Contributor','Viewer'].includes(b.value)){
   await db.prepare('UPDATE group_members SET role=? WHERE group_id=? AND profile_id=?').bind(b.value,group,p.id).run();
 }else if(member&&owner&&b.action==='transfer'){
   await db.batch([db.prepare("UPDATE dev_groups SET owner=?,details=json_remove(details,'$.listed') WHERE id=? AND owner=?").bind(p.id,group,id),
     db.prepare("UPDATE group_members SET role='Contributor' WHERE group_id=? AND profile_id IN (?,?)").bind(group,id,p.id),
     db.prepare('DELETE FROM team_invites WHERE team=?').bind(group)]);
 }else return fail('Cannot perform this membership action.',403);
 return json({ok:true});
}
async function developers(db,id,url){
 if(!await limit(db,'discover:'+id,90,60000))return fail('Please wait before searching again.',429);
 const q=clean(url.searchParams.get('q'),80).toLowerCase().replace(/^@/,''),after=clean(url.searchParams.get('after'),24);
 const connections=url.searchParams.has('connections');
 const rows=(await db.prepare(`WITH viewer AS (SELECT ? AS uid)
 SELECT p.handle,p.name,p.avatar_version,p.skills,p.developer_role,p.about,p.details,p.cover_version,
 CASE WHEN c.accepted=1 THEN 'connected' WHEN c.sender=v.uid THEN 'sent' WHEN c.target=v.uid THEN 'received' END AS connection
 FROM profiles p CROSS JOIN viewer v LEFT JOIN connections c ON (c.sender=v.uid AND c.target=p.id) OR (c.target=v.uid AND c.sender=p.id)
 WHERE p.id<>v.uid AND COALESCE(json_extract(p.preferences,'$.privateProfile'),0)=0 AND p.handle>? AND ${connections?'c.sender IS NOT NULL':"p.directory=1 AND instr(lower(p.handle||' '||p.name||' '||p.developer_role||' '||p.skills||' '||p.about||' '||p.details),?)>0"}
 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=v.uid AND peer=p.id) OR (peer=v.uid AND owner=p.id))
 AND NOT EXISTS(SELECT 1 FROM suspensions WHERE profile_id=p.id)
 ORDER BY p.handle LIMIT 21`).bind(id,after,...connections?[]:[q]).all()).results;
 return json({results:rows.slice(0,20).map(p=>({...p,details:JSON.parse(p.details)})),more:rows.length>20});
}
async function connectionsRoute(db,id,b){
 const p=await byHandle(db,clean(b.handle,24));
 if(!p||p.id===id||await suspended(db,p.id)||await isBlocked(db,id,p.id))return fail('Developer unavailable.',404);
 if(!await limit(db,'connect:'+id,30,60000))return fail('Too many requests.',429);
 if(b.action==='connect'&&p.directory)await db.prepare('INSERT OR IGNORE INTO connections(sender,target) VALUES(?,?)').bind(id,p.id).run();
 else if(b.action==='accept')await db.prepare('UPDATE connections SET accepted=1 WHERE sender=? AND target=?').bind(p.id,id).run();
 else if(b.action==='remove')await db.prepare('DELETE FROM connections WHERE (sender=? AND target=?) OR (target=? AND sender=?)').bind(id,p.id,id,p.id).run();
 else return fail('Invalid connection action.');
 return json({ok:true});
}
const postAccess=`(u.expires IS NULL OR u.expires>?) AND NOT EXISTS(SELECT 1 FROM suspensions WHERE profile_id=u.author)
 AND (u.author=v.uid OR ((u.audience='Everyone' OR EXISTS(SELECT 1 FROM connections c WHERE c.accepted=1 AND ((c.sender=v.uid AND c.target=u.author) OR (c.target=v.uid AND c.sender=u.author))))
 AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=v.uid AND peer=u.author) OR (peer=v.uid AND owner=u.author))))`;
async function updatesRoute(db,id,request,url,media){
 const now=Date.now();
 if(request.method==='GET'){
   if(url.searchParams.has('photo')){
     const row=await db.prepare('SELECT photo FROM updates u CROSS JOIN (SELECT ? uid) v WHERE u.id=? AND '+postAccess).bind(id,Number(url.searchParams.get('photo'))||0,now).first();
     const object=row?.photo&&await media.get(row.photo);
     if(!object)return fail('Photo unavailable.',404);
     return new Response(object.body,{headers:{...headers,'content-type':'image/jpeg'}});
   }
   const posts=(await db.prepare(`SELECT u.id,u.body,u.created,u.expires,u.audience,u.photo IS NOT NULL photo,p.handle,p.name,
   (SELECT json_group_array(json_object('handle',a.handle,'name',a.name,'body',r.body)) FROM update_responses r JOIN profiles a ON r.author=a.id
    WHERE r.post=u.id AND NOT EXISTS (SELECT 1 FROM blocks WHERE (owner=v.uid AND peer=r.author) OR (peer=v.uid AND owner=r.author))) replies
   FROM updates u JOIN profiles p ON u.author=p.id CROSS JOIN (SELECT ? uid) v WHERE ${postAccess} ORDER BY u.id DESC LIMIT 30`).bind(id,now).all()).results;
   return json({posts:posts.map(p=>({...p,replies:JSON.parse(p.replies)}))});
 }
 if(!await limit(db,'updates:'+id,25,60000))return fail('Please wait before posting.',429);
 const photo=request.headers.get('content-type')==='image/jpeg';
 let b;try{b=photo?JSON.parse(decodeURIComponent(request.headers.get('x-update'))):await input(request)}catch{return fail('Invalid update.')}const body=clean(b?.body,800);
 if(!body)return fail('Write an update.');
 if(b.edit!==undefined){
   if(photo||!Number.isSafeInteger(b.edit))return fail('Invalid update.');
   const saved=await db.prepare('UPDATE updates SET body=? WHERE id=? AND author=? AND (expires IS NULL OR expires>?) RETURNING id').bind(body,b.edit,id,now).first();
   return saved?json({ok:true}):fail('Update unavailable.',404);
 }
 if(b.post){
   const row=await db.prepare('SELECT u.id FROM updates u CROSS JOIN (SELECT ? uid) v WHERE u.id=? AND '+postAccess).bind(id,Number(b.post)||0,now).first();
   if(!row)return fail('Update unavailable.',404);
   await db.prepare('INSERT INTO update_responses(post,author,body) VALUES(?,?,?)').bind(row.id,id,body).run();
 }else{
   let key=null;
   if(photo){
     if(!await limit(db,'free-media:'+id,80,86400000))return fail('Daily upload limit reached.',429);
     const bytes=await boundedBytes(request,524288);
     if(bytes.length<32||bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)return fail('Invalid JPEG.');
     key=await media.key('update');await media.put(key,bytes,{httpMetadata:{contentType:'image/jpeg'}});
   }
   try{await db.prepare('INSERT INTO updates(author,body,audience,created,expires,photo) VALUES(?,?,?,?,?,?)').bind(id,body,b.audience==='Everyone'?'Everyone':'Connections',now,String(b.temporary)==='true'?now+86400000:null,key).run()}
   catch(error){if(key)await media.delete(key);throw error}
 }
 return json({ok:true});
}
async function cleanupTemporary(env){
 const db=env.DB,now=Date.now();
 for(const r of (await db.prepare('SELECT id,photo FROM updates WHERE expires<=? LIMIT 10').bind(now).all()).results){
   if(r.photo)await devchatMedia(env).delete(r.photo);
   await db.prepare('DELETE FROM updates WHERE id=? AND expires<=?').bind(r.id,now).run();
 }
 await db.prepare('DELETE FROM auth_attempts WHERE key IN (SELECT key FROM auth_attempts WHERE window_start<? LIMIT 40)').bind(now-2*86400000).run();
 for(const [table,col] of [['sessions','expires_at'],['activity','expires'],['team_invites','expires'],['email_tokens','expires_at'],['phone_challenges','expires_at']]){
   await db.prepare('DELETE FROM '+table+' WHERE rowid IN (SELECT rowid FROM '+table+' WHERE '+col+'<? LIMIT 40)').bind(now).run();
 }
}
async function communityRoute(request,env,url,auth,me){
 const db=env.DB,id=auth.id,path=url.pathname,post=request.method==='POST';
 if(path==='/api/preferences'&&post){
   const {key,value}=await input(request);
   if(!['muteDirect','muteGroups','mentionsOnly','dnd'].includes(key)||typeof value!=='boolean')return fail('Unknown preference.');
   const row=await db.prepare('UPDATE profiles SET preferences=json_set(preferences,?,json(?)) WHERE id=? RETURNING preferences').bind('$.'+key,JSON.stringify(value),id).first();
   return json({preferences:JSON.parse(row.preferences)});
 }
 if(path==='/api/portrait')return identityImage(request,env,url,id);
 if(path==='/api/public-projects'&&!post){
   if(!await limit(db,'project-search:'+id,45,60000))return fail('Please wait before searching again.',429);
   const q=clean(url.searchParams.get('q'),80).toLowerCase();
   const rows=(await db.prepare(`SELECT g.name,p.name owner,p.handle,
     json_extract(g.details,'$.description') description,json_extract(g.details,'$.technologies') technologies,
     json_extract(g.details,'$.skills') skills FROM dev_groups g JOIN profiles p ON p.id=g.owner
     WHERE json_extract(g.details,'$.listed')=1 AND COALESCE(json_extract(p.preferences,'$.privateProfile'),0)=0
     AND NOT EXISTS(SELECT 1 FROM blocks WHERE (owner=? AND peer=p.id) OR (peer=? AND owner=p.id))
     AND NOT EXISTS(SELECT 1 FROM suspensions WHERE profile_id=p.id)
     AND instr(lower(g.name||' '||COALESCE(json_extract(g.details,'$.description'),'')||' '||
       COALESCE(json_extract(g.details,'$.technologies'),'')||' '||COALESCE(json_extract(g.details,'$.skills'),'')),?)>0
     ORDER BY g.created_at DESC LIMIT 24`).bind(id,id,q).all()).results;
   return json({projects:rows});
 }
 if(path==='/api/discover'&&!post)return developers(db,id,url);
 if(path==='/api/connections'&&post)return connectionsRoute(db,id,await input(request));
 if(path==='/api/team'&&post)return teamRoute(db,id,await input(request));
 if(path==='/api/updates')return updatesRoute(db,id,request,url,devchatMedia(env,id));
 if(path==='/api/project'&&!post){
   const r=await roomFor(db,id,url.searchParams.get('peer'));
   if(!r?.group)return fail('Project not found.',404);
   const rows=(await db.prepare('SELECT '+messageColumns(1)+" FROM group_messages m JOIN profiles p ON p.id=m.sender WHERE m.group_id=? AND m.kind NOT IN ('deleted','voice','text') ORDER BY m.id DESC LIMIT 200").bind(id,r.group).all()).results;
   const progress=await db.prepare("SELECT COUNT(*) total,COUNT(CASE WHEN state='Completed' THEN 1 END) done FROM group_messages WHERE group_id=? AND kind='task'").bind(r.group).first();
   return json({items:rows.map(expandMessage),progress});
 }
 if(path==='/api/security'){
   if(post){
     const b=await input(request);
     if(b.action==='password'){
       if(!await limit(db,'password:'+id,6,HOUR))return fail('Too many attempts.',429);
       const c=await db.prepare('SELECT * FROM credentials WHERE profile_id=?').bind(id).first();
       if(!c||!passwordOk(b.password)||!passwordOk(b.current)||!equal(await verifier(b.current,c.salt,env.DEVCHAT_AUTH_PEPPER),c.verifier))return fail('Check current and new passwords.');
       const salt=randomHex(16),v=await verifier(b.password,salt,env.DEVCHAT_AUTH_PEPPER);
       await db.batch([db.prepare('UPDATE credentials SET salt=?,verifier=?,updated_at=? WHERE profile_id=?').bind(salt,v,Date.now(),id),db.prepare('DELETE FROM email_tokens WHERE profile_id=?').bind(id)]);
     }else if(b.action!=='revoke')return fail('Unknown action.');
     await db.batch([db.prepare('DELETE FROM sessions WHERE profile_id=? AND token_hash<>?').bind(id,auth.hash),db.prepare('DELETE FROM push_subscriptions WHERE profile_id=?').bind(id)]);
   }
   const sessions=(await db.prepare('SELECT last_active,expires_at,token_hash=? AS current FROM sessions WHERE profile_id=? AND expires_at>?').bind(auth.hash,id,Date.now()).all()).results;
   const blocked=(await db.prepare('SELECT handle FROM profiles JOIN blocks ON profiles.id=peer WHERE owner=?').bind(id).all()).results;
   return json({sessions,blocked});
 }
 if(path==='/api/admin/summary'&&!post){
   if(!adminAccount(env,id))return fail('Administrator access required.',403);
   const stats=await db.prepare(`SELECT (SELECT COUNT(*) FROM profiles) developers,(SELECT COUNT(DISTINCT profile_id) FROM sessions WHERE last_active>? AND expires_at>?) active,
     (SELECT COUNT(*) FROM messages)+(SELECT COUNT(*) FROM group_messages) messages,(SELECT COUNT(*) FROM dev_groups) projects,
     (SELECT COUNT(*) FROM reports WHERE status='open') pending,(SELECT COUNT(*) FROM free_media) objects,
     (SELECT COALESCE(SUM(size),0) FROM free_media) bytes,(SELECT COALESCE(SUM(size),0) FROM free_media WHERE object_key LIKE 'd1/voice/%') voiceBytes`).bind(Date.now()-75000,Date.now()).first();
   return json({...stats,...mediaCapacity(env)});
 }
 return null;
}

// Profile covers and project images use the existing authenticated media store.
async function identityImage(request,env,url,id){
 const db=env.DB,media=devchatMedia(env,id),group=groupId(url.searchParams.get('peer'));
 const member=group&&await groupFor(db,id,group);
 const p=!group&&await byHandle(db,clean(url.searchParams.get('peer'),24));
 if(group?!member:!p||await isBlocked(db,id,p.id)||await suspended(db,p.id))return fail('Image unavailable.',404);
 const table=group?'dev_groups':'profiles',key=group?'photo_key':'cover_key',version=group?'photo_version':'cover_version',target=group||p.id;
 if(p&&id!==p.id&&JSON.parse(p.preferences).privateProfile)return fail('Image unavailable.',404);
 const row=await db.prepare('SELECT '+key+' AS asset FROM '+table+' WHERE id=?').bind(target).first();
 if(request.method==='GET'){
   const obj=row?.asset&&await media.get(row.asset);
   if(!obj)return fail('Image unavailable.',404);
   return new Response(obj.body,{headers:{...headers,'content-type':'image/jpeg'}});
 }
 if(group?member.owner!==id&&member.role!=='Administrator':p.id!==id)return fail('Permission required.',403);
 if(!await limit(db,'identity-image:'+id,12,HOUR))return fail('Too many changes.',429);
 let next=null;
 if(!url.searchParams.has('remove')){
   if(request.headers.get('content-type')!=='image/jpeg')return fail('Use JPEG.');
   let data;try{data=await boundedBytes(request,524288)}catch{return fail('Use a smaller image.',413)}
   if(data.length<32||data[0]!==255||data[1]!==216||data[2]!==255||data.at(-2)!==255||data.at(-1)!==217)return fail('Invalid JPEG.');
   next=await media.key('portrait');await media.put(next,data,{httpMetadata:{contentType:'image/jpeg'}});
 }
 const stamp=next?Date.now():0;
 try{await db.prepare('UPDATE '+table+' SET '+key+'=?,'+version+'=? WHERE id=?').bind(next,stamp,target).run()}
 catch(error){if(next)await media.delete(next);throw error}
 if(row?.asset)await media.delete(row.asset);
 return json({version:stamp});
}
