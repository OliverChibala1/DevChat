// Release features. Every route is authenticated or has an explicit token-based authorization.
const HOUR=3600000;
const emailConfigured=env=>!!(env.DEVCHAT_TEST_MAILER?.send||typeof env.RESEND_API_KEY==='string'&&env.RESEND_API_KEY&&typeof env.DEVCHAT_EMAIL_FROM==='string'&&env.DEVCHAT_EMAIL_FROM);
const adminAccount=(env,id)=>typeof env.DEVCHAT_ADMIN_PROFILE_ID==='string'&&id===env.DEVCHAT_ADMIN_PROFILE_ID;
const suspended=async(db,id)=>!!await db.prepare('SELECT 1 FROM suspensions WHERE profile_id=?').bind(id).first();
const b64u=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const text64=s=>b64u(new TextEncoder().encode(s));
function pushConfig(env){
 try{
   const jwk=JSON.parse(env.DEVCHAT_VAPID_PRIVATE_JWK||'{}'),key=env.DEVCHAT_VAPID_PUBLIC_KEY,subject=env.DEVCHAT_PUSH_SUBJECT;
   if(jwk.kty!=='EC'||jwk.crv!=='P-256'||!jwk.d||!jwk.x||!jwk.y||typeof key!=='string'||!/^B[A-Za-z0-9_-]{86}$/.test(key)||typeof subject!=='string'||!(/^(mailto:|https:\/\/)/.test(subject)))return null;
   return {jwk,key,subject};
 }catch{return null}
}
function featureConfig(env){return {emailReady:emailConfigured(env),pushPublicKey:pushConfig(env)?.key||null,turnReady:!!(env.DEVCHAT_TURN_KEY_ID&&env.DEVCHAT_TURN_TOKEN),callsReady:env.DEVCHAT_CALLS==='true',...mediaLimits(env)}}
async function sendAccountMail(env,to,purpose,code){
 const subject=purpose==='verify'?'Verify your DevChat email':'Reset your DevChat password';
 const text=purpose==='verify'?'Your DevChat email verification code is: ':'Your DevChat password reset code is: ';
 const body=text+code+'\n\nThis code expires in 20 minutes. Do not share it with anyone. If you did not request this, ignore the message.';
 if(env.DEVCHAT_TEST_MAILER?.send)return env.DEVCHAT_TEST_MAILER.send({to,subject,text:body,code,purpose});
 if(!emailConfigured(env))throw Error('mail_not_configured');
 const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+env.RESEND_API_KEY,'content-type':'application/json'},body:JSON.stringify({from:env.DEVCHAT_EMAIL_FROM,to:[to],subject,text:body}),redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!res.ok)throw Error('mail_delivery_failed');
}
async function issueEmailCode(db,env,profile,purpose){
 const token=randomHex(16),hash=await digest(token),now=Date.now();
 // Bind the code to the exact email and account.
 await db.batch([db.prepare('DELETE FROM email_tokens WHERE profile_id=? AND purpose=?').bind(profile.id,purpose),db.prepare('INSERT INTO email_tokens(token_hash,profile_id,purpose,email,expires_at,created_at) VALUES(?,?,?,?,?,?)').bind(hash,profile.id,purpose,profile.email,now+20*60000,now)]);
 try{await sendAccountMail(env,profile.email,purpose,token)}catch(e){await db.prepare('DELETE FROM email_tokens WHERE token_hash=?').bind(hash).run();throw e}
}
function normalizedCode(value){const s=clean(value,80).toLowerCase().replace(/[\s-]/g,'');return /^[0-9a-f]{32}$/.test(s)?s:null}
async function unauthEmail(request,env,url,ctx){
 if(!['/api/email/reset-request','/api/email/reset-confirm'].includes(url.pathname)||request.method!=='POST')return null;
 const db=env.DB,ip=request.headers.get('cf-connecting-ip')||'unknown',b=await input(request);
 if(!emailConfigured(env))return fail('Email recovery is not configured. Use your saved recovery code.',503);
 const email=privateEmail(b.email);
 if(!email)return fail('Enter your email address.');
 if(url.pathname.endsWith('reset-request')){
   const ok=await limit(db,'email-reset-ip:'+ip,20,HOUR);
   if(!ok)return fail('Too many requests. Try again later.',429);
   const generic=json({ok:true,message:'If this email matches an account, a reset code has been sent.'});
   if(!await limit(db,'email-reset-account:'+email,3,HOUR))return generic;
   const p=await db.prepare('SELECT id,email FROM profiles WHERE lower(trim(email))=? AND (email_verified=1 OR email_login=1) AND (SELECT count(*) FROM profiles WHERE lower(trim(email))=?)=1').bind(email,email).first();
   if(p&&!await suspended(db,p.id)){const delivery=issueEmailCode(db,env,p,'reset').catch(()=>{});if(ctx?.waitUntil)ctx.waitUntil(delivery);else await delivery}
   return generic;
 }
 if(!passwordOk(b.password)||!normalizedCode(b.code))return fail('Enter the reset code and a password of 6–128 characters.');
 if(!await limit(db,'email-confirm-ip:'+ip,50,HOUR)||!await limit(db,'email-confirm-account:'+email,10,HOUR))return fail('Too many attempts. Try again later.',429);
 const hash=await digest(normalizedCode(b.code)),now=Date.now();
 const p=await db.prepare("SELECT p.id FROM profiles p JOIN email_tokens t ON t.profile_id=p.id WHERE lower(trim(p.email))=? AND (p.email_verified=1 OR p.email_login=1) AND t.email=p.email AND t.token_hash=? AND t.purpose='reset' AND t.expires_at>?").bind(email,hash,now).first();
 if(!p||await suspended(db,p.id))return fail('Invalid or expired email recovery code.',401);
 if(typeof env.DEVCHAT_AUTH_PEPPER!=='string'||env.DEVCHAT_AUTH_PEPPER.length<32)return fail('Account service is unavailable.',503);
 const d=await credentialData(b.password,env.DEVCHAT_AUTH_PEPPER);
 // Consume the one-use token before changing credentials. Concurrent reset requests
 // cannot reuse it; a failed update requires a fresh reset request.
 const consumed=await db.prepare("DELETE FROM email_tokens WHERE token_hash=? AND profile_id=? AND purpose='reset' AND expires_at>? RETURNING profile_id").bind(hash,p.id,now).first();
 if(!consumed)return fail('Invalid or already used recovery code.',401);
 const changed=await db.prepare("UPDATE credentials SET salt=?,verifier=?,recovery_hash=?,updated_at=? WHERE profile_id=? AND EXISTS(SELECT 1 FROM profiles WHERE id=credentials.profile_id AND (email_verified=1 OR email_login=1) AND lower(trim(email))=?) RETURNING profile_id").bind(d.salt,d.verifier,d.recoveryHash,now,p.id,email).first();
 if(!changed)return fail('Your account email changed. Request another recovery code.',401);
 await db.batch([db.prepare('UPDATE profiles SET email_verified=1 WHERE id=? AND lower(trim(email))=?').bind(p.id,email),db.prepare('DELETE FROM email_tokens WHERE profile_id=?').bind(p.id),db.prepare('DELETE FROM sessions WHERE profile_id=?').bind(p.id),db.prepare('DELETE FROM push_subscriptions WHERE profile_id=?').bind(p.id)]);
 return newSession(db,p.id,{profile:await ownProfile(db,p.id),recoveryCode:d.recoveryCode});
}
async function emailRoutes(request,env,url,id){
 const db=env.DB;
 if(url.pathname==='/api/email/verify-request'&&request.method==='POST'){
   if(!emailConfigured(env))return fail('Email verification is not configured yet.',503);
   const p=await db.prepare('SELECT id,email,email_verified FROM profiles WHERE id=?').bind(id).first();
   if(p.email_verified)return json({ok:true,message:'Your email is already verified.'});
   if(!privateEmail(p.email))return fail('Add a valid email address in your profile.');
   if(!await limit(db,'email-verify:'+id,3,HOUR))return fail('Too many verification requests. Try again later.',429);
   try{await issueEmailCode(db,env,p,'verify')}catch{return fail('Email delivery failed. Try again later.',503)}
   return json({ok:true,message:'Verification code sent.'});
 }
 if(url.pathname==='/api/email/verify-confirm'&&request.method==='POST'){
   const b=await input(request),code=normalizedCode(b.code);
   if(!code)return fail('Enter the verification code from your email.');
   if(!await limit(db,'email-verify-confirm:'+id,12,HOUR))return fail('Too many attempts. Try again later.',429);
   const hash=await digest(code),now=Date.now();
   const p=await db.prepare("UPDATE profiles SET email_verified=1 WHERE id=? AND EXISTS(SELECT 1 FROM email_tokens WHERE profile_id=profiles.id AND email=profiles.email AND token_hash=? AND purpose='verify' AND expires_at>?) RETURNING id").bind(id,hash,now).first();
   if(!p)return fail('Invalid or expired verification code.',401);
   await db.prepare("DELETE FROM email_tokens WHERE profile_id=? AND purpose='verify'").bind(id).run();
   return json({profile:await ownProfile(db,id)});
 }
 return null;
}
const reportReasons=new Set(['harassment','spam','impersonation','unsafe-content','other']);
async function moderationRoutes(request,env,url,id){
 const db=env.DB,path=url.pathname,method=request.method;
 if(path==='/api/admin/status'&&method==='GET')return json({admin:adminAccount(env,id)});
 if(path==='/api/report'&&method==='POST'){
   const b=await input(request),reason=clean(b.reason,40),details=clean(b.details,600),peer=clean(b.peer,90),mid=Number(b.message_id||0);
   if(!reportReasons.has(reason)||!peer)return fail('Select a reason for your report.');
   if(!await limit(db,'report:'+id,8,HOUR))return fail('Too many reports. Try again later.',429);
   let target,excerpt='',context='profile';
   const gid=groupId(peer);
   if(gid){
     if(!await groupFor(db,id,gid)||!Number.isSafeInteger(mid)||mid<1)return fail('Message not found.',404);
     const m=await db.prepare('SELECT sender,body,kind FROM group_messages WHERE group_id=? AND id=?').bind(gid,mid).first();
     if(!m)return fail('Message not found.',404);target=m.sender;excerpt=clean(m.body,800);context='group message';
   }else{
     const p=await byHandle(db,clean(peer,24));if(!p)return fail('User not found.',404);target=p.id;
     if(mid){if(!Number.isSafeInteger(mid)||mid<1)return fail('Invalid message.');const m=await db.prepare('SELECT body,kind FROM messages WHERE id=? AND sender=? AND recipient=?').bind(mid,target,id).first();if(!m)return fail('Message not found.',404);excerpt=clean(m.body,800);context='direct message'}
   }
   if(target===id)return fail('You cannot report yourself.');
   await db.prepare('INSERT INTO reports(id,reporter,target,reason,details,context,excerpt,created_at) VALUES(?,?,?,?,?,?,?,?)').bind(crypto.randomUUID(),id,target,reason,details,context,excerpt,Date.now()).run();
   return json({ok:true});
 }
 if(!path.startsWith('/api/admin/'))return null;
 if(!adminAccount(env,id))return fail('Administrator access required.',403);
 if(path==='/api/admin/reports'&&method==='GET'){
   const status=url.searchParams.get('status')==='resolved'?'resolved':'open';
   const reports=(await db.prepare('SELECT r.id,r.reason,r.details,r.context,r.excerpt,r.status,r.created_at,t.handle AS target_handle,t.name AS target_name,p.handle AS reporter_handle,CASE WHEN s.profile_id IS NULL THEN 0 ELSE 1 END AS suspended FROM reports r JOIN profiles t ON t.id=r.target JOIN profiles p ON p.id=r.reporter LEFT JOIN suspensions s ON s.profile_id=r.target WHERE r.status=? ORDER BY r.created_at DESC LIMIT 100').bind(status).all()).results;
   return json({reports});
 }
 if(path==='/api/admin/action'&&method==='POST'){
   const b=await input(request),action=clean(b.action,30),report=clean(b.report,60);
   if(!['resolve','suspend','unsuspend'].includes(action))return fail('Invalid moderation action.');
   const r=await db.prepare('SELECT * FROM reports WHERE id=?').bind(report).first();
   if(!r)return fail('Report not found.',404);if(r.target===id)return fail('Cannot moderate your own account.',403);
   const now=Date.now(),stmts=[db.prepare('INSERT INTO moderation_audit(id,admin_id,report_id,target,action,created_at) VALUES(?,?,?,?,?,?)').bind(crypto.randomUUID(),id,report,r.target,action,now)];
   if(action==='suspend')stmts.push(db.prepare('INSERT INTO suspensions(profile_id,created_at,reason,admin_id) VALUES(?,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET created_at=excluded.created_at,reason=excluded.reason,admin_id=excluded.admin_id').bind(r.target,now,r.reason,id),db.prepare('DELETE FROM sessions WHERE profile_id=?').bind(r.target),db.prepare('DELETE FROM push_subscriptions WHERE profile_id=?').bind(r.target),db.prepare("UPDATE call_sessions SET state='ended',updated_at=? WHERE (caller=? OR callee=?) AND state IN ('ringing','accepted')").bind(now,r.target,r.target));
   if(action==='unsuspend')stmts.push(db.prepare('DELETE FROM suspensions WHERE profile_id=?').bind(r.target));
   if(action!=='unsuspend')stmts.push(db.prepare("UPDATE reports SET status='resolved',reviewed_at=? WHERE id=?").bind(now,report));
   await db.batch(stmts);return json({ok:true});
 }
 return fail('Not found.',404);
}
// Only mainstream Web Push service hosts are accepted. Never relay requests to arbitrary URLs.
function safePushEndpoint(raw){
 try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||u.hash||u.href.length>2000)return null;
 const host=u.hostname;const allowed=host==='fcm.googleapis.com'||host==='updates.push.services.mozilla.com'||host.endsWith('.push.services.mozilla.com')||host==='web.push.apple.com'||host.endsWith('.push.apple.com')||host.endsWith('.notify.windows.com');
 return allowed?u.href:null}catch{return null}
}
async function vapidAuthorization(cfg,endpoint){
 const jwt=text64(JSON.stringify({typ:'JWT',alg:'ES256'}))+'.'+text64(JSON.stringify({aud:new URL(endpoint).origin,exp:Math.floor(Date.now()/1000)+3600,sub:cfg.subject}));
 const key=await crypto.subtle.importKey('jwk',cfg.jwk,{name:'ECDSA',namedCurve:'P-256'},false,['sign']);
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key,encoder.encode(jwt));
 return 'vapid t='+jwt+'.'+b64u(signature)+', k='+cfg.key;
}
async function deliverPush(env,targetIds,call=false){
 const cfg=pushConfig(env);
 if(!cfg||!targetIds.length)return;
 const ids=[...new Set(targetIds)].slice(0,21);
 const endpoints=(await env.DB.prepare(`SELECT p.endpoint FROM push_subscriptions p
   JOIN sessions s ON p.session_hash=s.token_hash AND p.profile_id=s.profile_id
   WHERE s.expires_at>? AND p.profile_id IN (${ids.map(()=>'?').join(',')}) ORDER BY p.created_at DESC`)
   .bind(Date.now(),...ids).all()).results;
 // Limit concurrent connections and sign once per provider, even for groups.
 const signed=new Map();
 async function send(item){
   const endpoint=safePushEndpoint(item.endpoint);if(!endpoint)return;
   try{
     const origin=new URL(endpoint).origin;
     if(!signed.has(origin))signed.set(origin,vapidAuthorization(cfg,endpoint));
     const authorization=await signed.get(origin);
     const response=env.DEVCHAT_TEST_PUSH?.send?await env.DEVCHAT_TEST_PUSH.send({endpoint,authorization}):
       await fetch(endpoint,{method:'POST',headers:{Authorization:authorization,TTL:call?'40':'300',
         Urgency:call?'high':'normal',Topic:call?'devchat-call':'devchat-update'},
         redirect:'error',signal:AbortSignal.timeout(5000)});
     if(response.status===404||response.status===410)
       await env.DB.prepare('DELETE FROM push_subscriptions WHERE endpoint=?').bind(endpoint).run();
   }catch{}
 }
 for(let i=0;i<endpoints.length;i+=5)await Promise.all(endpoints.slice(i,i+5).map(send));
}
function later(ctx,promise){if(ctx?.waitUntil)ctx.waitUntil(promise.catch(()=>{}));else return promise.catch(()=>{})}
async function notifyConversation(env,ctx,group,recipient,sender,body='',call=false){
 if(!pushConfig(env)||!group&&recipient===sender)return;
 return later(ctx,(async()=>{
   const peer=group?'group:'+group:(await getProfile(env.DB,sender)).handle;
   const targets=(await env.DB.prepare(`SELECT p.id,p.handle,p.preferences FROM profiles p
     WHERE ${group?'p.id IN (SELECT profile_id FROM group_members WHERE group_id=?)':'p.id=?'}
     AND p.id<>? AND NOT EXISTS(SELECT 1 FROM chat_settings c WHERE c.owner=p.id AND c.peer=? AND c.muted=1)
     AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=p.id AND b.peer=?) OR (b.owner=? AND b.peer=p.id))
     AND EXISTS(SELECT 1 FROM push_subscriptions s WHERE s.profile_id=p.id)`)
     .bind(group||recipient,sender,peer,sender,sender).all()).results;
   await deliverPush(env,targets.filter(p=>wantsAlert(JSON.parse(p.preferences),group,p.handle,body)).map(p=>p.id),call);
 })());
}
// Android only needs a count. Keep names and message bodies off the background connection.
async function inboxCount(db,id,me,since){
 const serverTime=Date.now(),prefs=JSON.parse(me.preferences);
 let count=0;
 if(since>0&&since<serverTime&&wantsAlert(prefs,false)){
   const result=await db.prepare(`SELECT count(*) AS total FROM messages m
     JOIN profiles p ON p.id=m.sender
     LEFT JOIN receipts r ON r.owner=m.recipient AND r.peer=m.sender
     WHERE m.recipient=? AND m.sender<>m.recipient AND m.id>coalesce(r.read_id,0)
       AND m.created_at>? AND m.created_at<=?
       AND NOT EXISTS(SELECT 1 FROM chat_settings c WHERE c.owner=m.recipient AND c.peer=p.handle AND c.muted=1)
       AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=m.recipient AND b.peer=m.sender) OR (b.owner=m.sender AND b.peer=m.recipient))`)
     .bind(id,since,serverTime).first();
   count=result.total;
 }
 if(since>0&&since<serverTime&&!prefs.dnd&&!prefs.silent&&!prefs.muteGroups){
   const groups=await db.prepare(`SELECT ${prefs.mentionsOnly?'m.body':'count(*) AS total'} FROM group_members gm
     JOIN group_messages m ON gm.group_id=m.group_id AND m.id>gm.read_id
     WHERE gm.profile_id=? AND m.sender<>gm.profile_id AND m.created_at>? AND m.created_at<=?
       AND NOT EXISTS(SELECT 1 FROM chat_settings c WHERE c.owner=gm.profile_id AND c.peer='group:'||gm.group_id AND c.muted=1)
       AND NOT EXISTS(SELECT 1 FROM blocks b WHERE (b.owner=gm.profile_id AND b.peer=m.sender) OR (b.owner=m.sender AND b.peer=gm.profile_id))
       ${prefs.mentionsOnly?'AND instr(lower(m.body),?)>0 ORDER BY m.id DESC LIMIT 200':''}`)
     .bind(id,since,serverTime,...(prefs.mentionsOnly?['@'+me.handle]:[])).all();
   count+=prefs.mentionsOnly?groups.results.filter(m=>wantsAlert(prefs,true,me.handle,m.body)).length:groups.results[0].total;
 }
 return json({account_id:id,serverTime,count:Math.min(count,100)});
}
async function pushRoutes(request,env,url,auth,me){
 const db=env.DB,path=url.pathname,{id,hash}=auth;
 if(path==='/api/inbox'&&request.method==='GET'){
   const since=url.searchParams.get('since');
   if(!/^\d{1,16}$/.test(since))return fail('Invalid checkpoint.');
   return inboxCount(db,id,me,Number(since));
 }
 if(!['/api/push/subscribe','/api/push/unsubscribe','/api/push/status'].includes(path)||request.method!=='POST')return null;
 const b=await input(request),endpoint=safePushEndpoint(b.endpoint);
 if(!endpoint)return fail('Unsupported or invalid notification subscription.');
 if(path.endsWith('unsubscribe')){
   await db.prepare('DELETE FROM push_subscriptions WHERE endpoint=? AND profile_id=?').bind(endpoint,id).run();
   return json({ok:true});
 }
 if(path.endsWith('status')){
   const row=await db.prepare('SELECT 1 FROM push_subscriptions WHERE endpoint=? AND profile_id=? AND session_hash=?').bind(endpoint,id,hash).first();
   return json({active:!!row});
 }
 if(!pushConfig(env))return fail('Notifications are not configured on this server.',503);
 if(!await limit(db,'push-sub:'+id,20,HOUR))return fail('Too many notification registrations.',429);
 await db.prepare('DELETE FROM push_subscriptions WHERE profile_id=? AND (session_hash IS NULL OR NOT EXISTS (SELECT 1 FROM sessions WHERE token_hash=session_hash AND expires_at>?))').bind(id,Date.now()).run();
 const result=await db.prepare(`INSERT INTO push_subscriptions(endpoint,profile_id,created_at,session_hash)
   SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM push_subscriptions WHERE profile_id=? AND endpoint<>?)<5
   ON CONFLICT(endpoint) DO UPDATE SET created_at=excluded.created_at,session_hash=excluded.session_hash
     WHERE push_subscriptions.profile_id=excluded.profile_id RETURNING profile_id`).bind(endpoint,id,Date.now(),hash,id,endpoint).first();
 if(!result)return fail('Device limit reached or subscription already in use. Disable notifications on another device first.',409);
 return json({ok:true});
}
// One-to-one WebRTC calls: the server relays signaling only, not media.
const CALL_RE=/^[0-9a-f-]{36}$/;
function sanitizedSDP(value,type){if(!value||value.type!==type||typeof value.sdp!=='string'||value.sdp.length<10||value.sdp.length>13000||!value.sdp.startsWith('v=0'))return null;return JSON.stringify({type,sdp:value.sdp})}
async function callParticipant(db,id,call){return db.prepare('SELECT c.*,a.handle AS caller_handle,a.name AS caller_name,b.handle AS callee_handle,b.name AS callee_name FROM call_sessions c JOIN profiles a ON a.id=c.caller JOIN profiles b ON b.id=c.callee WHERE c.id=? AND (c.caller=? OR c.callee=?)').bind(call,id,id).first()}
function callExpired(c,now=Date.now()){return ['ringing','accepted'].includes(c.state)&&(c.expires_at<=now||c.state==='accepted'&&(c.caller_seen<now-75000||c.callee_seen<now-75000))}
function publicCall(c,id){return {id:c.id,mode:c.mode,state:callExpired(c)?'expired':c.state,outgoing:c.caller===id,peer:{handle:c.caller===id?c.callee_handle:c.caller_handle,name:c.caller===id?c.callee_name:c.caller_name},offer:JSON.parse(c.offer),answer:c.answer?JSON.parse(c.answer):null,expires_at:c.expires_at}}
async function iceServers(env){
 const fallback=[{urls:['stun:stun.cloudflare.com:3478','stun:stun.cloudflare.com:443']}];
 if(!env.DEVCHAT_TURN_KEY_ID||!env.DEVCHAT_TURN_TOKEN)return {iceServers:fallback,relay:false};
 if(!/^[A-Za-z0-9_-]{1,120}$/.test(env.DEVCHAT_TURN_KEY_ID))throw Error('turn_config');
 const res=await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/'+env.DEVCHAT_TURN_KEY_ID+'/credentials/generate-ice-servers',{method:'POST',headers:{Authorization:'Bearer '+env.DEVCHAT_TURN_TOKEN,'content-type':'application/json'},body:JSON.stringify({ttl:3600}),redirect:'error',signal:AbortSignal.timeout(7000)});
 if(!res.ok)throw Error('turn_unavailable');const data=await res.json();if(!Array.isArray(data.iceServers))throw Error('turn_unavailable');
 return {iceServers:data.iceServers,relay:true};
}
async function callRoutes(request,env,url,id,ctx){
 const path=url.pathname,method=request.method,db=env.DB,now=Date.now();
 if(!path.startsWith('/api/calls/'))return null;
 if(path==='/api/calls/ice'&&method==='GET'){
   if(!await limit(db,'ice:'+id,30,HOUR))return fail('Too many call setup requests.',429);
   try{return json(await iceServers(env))}catch{return fail('Call relay is temporarily unavailable.',503)}
 }
 if(path==='/api/calls/incoming'&&method==='GET'){
   const c=await db.prepare("SELECT c.*,a.handle AS caller_handle,a.name AS caller_name,b.handle AS callee_handle,b.name AS callee_name FROM call_sessions c JOIN profiles a ON a.id=c.caller JOIN profiles b ON b.id=c.callee WHERE c.callee=? AND c.state='ringing' AND c.expires_at>? ORDER BY c.created_at DESC LIMIT 1").bind(id,now).first();
   return json({call:c?publicCall(c,id):null});
 }
 if(path==='/api/calls/start'&&method==='POST'){
   const b=await input(request),peer=await byHandle(db,clean(b.peer,24)),offer=sanitizedSDP(b.offer,'offer'),mode=b.mode;
   if(!peer||peer.id===id||!offer||!['voice','video'].includes(mode))return fail('Invalid call.');
   if(await isBlocked(db,id,peer.id)||await suspended(db,peer.id))return fail('Calling is unavailable for this conversation.',403);
   if(!await limit(db,'call-start:'+id,12,HOUR))return fail('Too many call attempts.',429);
   const call=crypto.randomUUID();
   await db.prepare("UPDATE call_sessions SET state='ended',updated_at=? WHERE state='accepted' AND (caller IN (?,?) OR callee IN (?,?)) AND (caller_seen<? OR callee_seen<?)").bind(now,id,peer.id,id,peer.id,now-75000,now-75000).run();
   // Conditional insert excludes simultaneous active calls for either participant.
   const result=await db.prepare("INSERT INTO call_sessions(id,caller,callee,mode,state,offer,created_at,updated_at,expires_at,caller_seen,callee_seen) SELECT ?,?,?,?,'ringing',?,?,?,?,?,? WHERE NOT EXISTS(SELECT 1 FROM call_sessions WHERE state IN ('ringing','accepted') AND expires_at>? AND (caller IN (?,?) OR callee IN (?,?))) RETURNING id").bind(call,id,peer.id,mode,offer,now,now,now+45000,now,now,now,id,peer.id,id,peer.id).first();
   if(!result)return fail('One of the participants is already in a call.',409);
   await notifyConversation(env,ctx,null,peer.id,id,'',true);return json({call:publicCall(await callParticipant(db,id,call),id)});
 }
 const call=url.searchParams.get('id');if(!CALL_RE.test(call||''))return fail('Call not found.',404);
 const c=await callParticipant(db,id,call);if(!c)return fail('Call not found.',404);
 if(await isBlocked(db,c.caller,c.callee)||await suspended(db,c.caller)||await suspended(db,c.callee))return fail('Calling is unavailable.',403);
 if(path==='/api/calls/status'&&method==='GET'){
   if(c.state==='accepted'&&!callExpired(c,now)){const col=c.caller===id?'caller_seen':'callee_seen';if(c[col]<now-15000){await db.prepare('UPDATE call_sessions SET '+col+'=? WHERE id=?').bind(now,call).run();c[col]=now}}
   const after=Number(url.searchParams.get('after')||0);
   const candidates=(await db.prepare('SELECT id,candidate FROM call_candidates WHERE call_id=? AND sender<>? AND id>? ORDER BY id ASC LIMIT 100').bind(call,id,Number.isSafeInteger(after)&&after>=0?after:0).all()).results;
   return json({call:publicCall(c,id),candidates:candidates.map(v=>({id:v.id,candidate:JSON.parse(v.candidate)}))});
 }
 if(callExpired(c,now))return fail('The call has expired.',409);
 if(path==='/api/calls/answer'&&method==='POST'){
   if(c.callee!==id||c.state!=='ringing')return fail('The call is no longer ringing.',409);
   const b=await input(request),answer=sanitizedSDP(b.answer,'answer');if(!answer)return fail('Invalid call answer.');
   const changed=await db.prepare("UPDATE call_sessions SET state='accepted',answer=?,updated_at=?,expires_at=?,caller_seen=?,callee_seen=? WHERE id=? AND callee=? AND state='ringing' AND expires_at>? RETURNING id").bind(answer,now,now+2*HOUR,now,now,call,id,now).first();if(!changed)return fail('The call is no longer ringing.',409);
   return json({ok:true});
 }
 if(path==='/api/calls/candidate'&&method==='POST'){
   if(!['ringing','accepted'].includes(c.state))return fail('Call ended.',409);
   const b=await input(request),candidate=b.candidate;
   if(!candidate||typeof candidate.candidate!=='string'||candidate.candidate.length>1500||candidate.candidate.length<8||typeof candidate.sdpMid!=='string'&&candidate.sdpMid!==null||!Number.isInteger(candidate.sdpMLineIndex)&&candidate.sdpMLineIndex!==null)return fail('Invalid ICE candidate.');
   if(!await limit(db,'ice-candidate:'+call+':'+id,100,2*HOUR))return fail('Too many call candidates.',429);
   const safe={candidate:candidate.candidate,sdpMid:candidate.sdpMid,sdpMLineIndex:candidate.sdpMLineIndex,usernameFragment:clean(candidate.usernameFragment,120)||undefined};
   await db.prepare('INSERT INTO call_candidates(call_id,sender,candidate,created_at) VALUES(?,?,?,?)').bind(call,id,JSON.stringify(safe),now).run();return json({ok:true});
 }
 if(path==='/api/calls/end'&&method==='POST'){
   const b=await input(request),state=b.decline===true&&c.callee===id&&c.state==='ringing'?'declined':'ended';
   await db.prepare("UPDATE call_sessions SET state=?,updated_at=? WHERE id=? AND state IN ('ringing','accepted')").bind(state,now,call).run();return json({ok:true});
 }
 return fail('Not found.',404);
}
