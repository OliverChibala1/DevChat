// Independent account authentication. The secret pepper is provisioned separately.
const SESSION_COOKIE='__Host-devchat';
const SESSION_MS=30*24*60*60*1000;
const encoder=new TextEncoder();
const hex=b=>Array.from(new Uint8Array(b),n=>n.toString(16).padStart(2,'0')).join('');
const unhex=s=>Uint8Array.from(s.match(/../g)||[],x=>parseInt(x,16));
const randomHex=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',encoder.encode(s)));
function equal(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0}
function passwordOk(p){return typeof p==='string'&&p.length>=6&&p.length<=128}
function privateEmail(value){const email=clean(value,254).toLowerCase();return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)?email:''}
async function verifier(password,salt,pepper){
 const hmac=await crypto.subtle.importKey('raw',encoder.encode(pepper),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 const keyed=await crypto.subtle.sign('HMAC',hmac,encoder.encode(password));
 const key=await crypto.subtle.importKey('raw',keyed,'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:unhex(salt),iterations:100000},key,256));
}
const tokenFrom=req=>{const h=req.headers.get('cookie')||'';return h.split(';').map(x=>x.trim()).find(x=>x.startsWith(SESSION_COOKIE+'='))?.slice(SESSION_COOKIE.length+1)||''};
async function authSession(db,req){
 const token=tokenFrom(req);if(!/^[a-f0-9]{64}$/.test(token))return null;
 const hash=await digest(token);const row=await db.prepare('SELECT profile_id,expires_at FROM sessions WHERE token_hash=?').bind(hash).first();
 if(!row)return null;
 if(row.expires_at<=Date.now()){await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(hash).run();return null}
 return {id:row.profile_id,hash};
}
function sessionCookie(token,age=2592000){return SESSION_COOKIE+'='+token+'; Path=/; Max-Age='+age+'; Secure; HttpOnly; SameSite=Lax'}
function cookieJson(value,token,age,status=200){return new Response(JSON.stringify(value),{status,headers:{...headers,'content-type':'application/json; charset=utf-8','set-cookie':sessionCookie(token,age)}})}
async function newSession(db,id,value){const token=randomHex(32);await db.prepare('INSERT INTO sessions(token_hash,profile_id,expires_at) VALUES(?,?,?)').bind(await digest(token),id,Date.now()+SESSION_MS).run();return cookieJson(value,token)}
async function limit(db,key,max,period){
 const now=Date.now(),k=await digest(key),cut=now-period;
 const row=await db.prepare('INSERT INTO auth_attempts(key,window_start,attempts) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET attempts=CASE WHEN window_start<? THEN 1 ELSE attempts+1 END,window_start=CASE WHEN window_start<? THEN excluded.window_start ELSE window_start END RETURNING attempts').bind(k,now,cut,cut).first();
 return row.attempts<=max;
}
function trustedLegacy(env,request){return env.DEVCHAT_SITES_AUTH==='true'?request.headers.get('oai-authenticated-user-id'):null}
async function ownProfile(db,id){const p=await db.prepare('SELECT id AS account_id,handle,name,last_seen,avatar_version,email,email_verified,about,developer_role,skills,share_presence,share_reads,directory,details,preferences,cover_version FROM profiles WHERE id=?').bind(id).first();return p?{...p,details:JSON.parse(p.details),preferences:JSON.parse(p.preferences)}:null}
async function credentialData(password,pepper){const salt=randomHex(16),recoveryCode=randomHex(16);return {salt,verifier:await verifier(password,salt,pepper),recoveryHash:await digest(recoveryCode),recoveryCode}}
async function handleAuth(request,env,url){
 const db=env.DB,path=url.pathname,method=request.method,pepper=env.DEVCHAT_AUTH_PEPPER;
 const siteMode=env.DEVCHAT_SITES_AUTH==='true';
 if(path==='/api/config'&&method==='GET')return json({legacyMigration:siteMode,accountsReady:typeof pepper==='string'&&pepper.length>=32,...featureConfig(env)});
 if(!['/api/register','/api/login','/api/link','/api/recover','/api/logout'].includes(path)||method!=='POST')return null;
 if(path==='/api/logout'){
   const auth=await authSession(db,request);if(auth)await db.prepare('DELETE FROM sessions WHERE token_hash=?').bind(auth.hash).run();
   return cookieJson({ok:true},'',0);
 }
 if(typeof pepper!=='string'||pepper.length<32)return fail('Account service is not configured. Please contact the app owner.',503);
 const b=await input(request),handle=clean(b.handle,25).toLowerCase(),password=b.password,email=privateEmail(b.email),ip=request.headers.get('cf-connecting-ip')||'unknown';
 if(path==='/api/register'){
   const name=clean(b.name,60);
   const handle=b.handle===undefined?'dev_'+randomHex(8):clean(b.handle,25).toLowerCase();
   if(!validHandle(handle)||!name||!email||!passwordOk(password))return fail('Enter a name, a valid email and a password of 6–128 characters.');
   if(!await limit(db,'signup:'+ip,30,3600000))return fail('Too many registrations. Try again later.',429);
   if(await byUsername(db,handle))return fail('That username is taken.',409);
   const id='local:'+crypto.randomUUID(),d=await credentialData(password,pepper),now=Date.now();
   try{await db.batch([db.prepare("INSERT INTO profiles(id,handle,name,created_at,last_seen,email,email_login) SELECT ?,?,?,?,?,?,1 WHERE NOT EXISTS(SELECT 1 FROM profiles WHERE json_extract(details,'$.username')=?)").bind(id,handle,name,now,now,email,handle),db.prepare('INSERT INTO credentials(profile_id,salt,verifier,recovery_hash,updated_at) VALUES(?,?,?,?,?)').bind(id,d.salt,d.verifier,d.recoveryHash,now)])}catch(e){
     if(/duplicate email/i.test(e.message))return fail('This email is already in use. Sign in instead.',409);
     if(/profiles.handle/i.test(e.message))return fail('That username is taken.',409);
     throw e;
   }
   return newSession(db,id,{profile:await ownProfile(db,id),recoveryCode:d.recoveryCode});
 }
 if(path==='/api/link'){
   const id=trustedLegacy(env,request);if(!id)return fail('Verify your earlier DevChat profile first.',401);
   const p=await getProfile(db,id);if(!p)return fail('No previous DevChat profile was found.',404);
   if(!email||!passwordOk(password))return fail('Enter a valid email and a password of 6–128 characters.');
   if(await db.prepare('SELECT 1 FROM credentials WHERE profile_id=?').bind(id).first())return fail('This account already has a DevChat password. Sign in normally.',409);
   if(!await limit(db,'link:'+id,6,900000))return fail('Try again later.',429);
   const d=await credentialData(password,pepper);
   try{await db.batch([db.prepare('INSERT INTO credentials(profile_id,salt,verifier,recovery_hash,updated_at) VALUES(?,?,?,?,?)').bind(id,d.salt,d.verifier,d.recoveryHash,Date.now()),db.prepare('UPDATE profiles SET email_verified=CASE WHEN email=? THEN email_verified ELSE 0 END,email=? WHERE id=?').bind(email,email,id)])}catch{return fail('This account could not be linked. Try signing in.',409)}
   return newSession(db,id,{profile:await ownProfile(db,id),recoveryCode:d.recoveryCode});
 }
 const useEmail=!!email;
 if(!(useEmail?email:validHandle(handle))||!passwordOk(password))return fail(path==='/api/login'?'Incorrect sign-in details.':'Enter your email or username, recovery code and a new password of 6–128 characters.',400);
 if(!await limit(db,'auth-ip:'+ip,120,900000))return fail('Too many attempts. Try again in 15 minutes.',429);
 let p;
 if(useEmail){
   const {results}=await db.prepare('SELECT id,handle FROM profiles WHERE lower(trim(email))=? LIMIT 2').bind(email).all();
   if(results.length>1)return fail('Shared email. Use your previous username to sign in.',409);
   p=results[0];
 }else p=await byHandle(db,handle);
 const accountKey='auth-user:'+(p?.handle||(useEmail?email:handle));
 if(!await limit(db,accountKey,10,900000))return fail('Too many attempts. Try again in 15 minutes.',429);
 const c=p?await db.prepare('SELECT * FROM credentials WHERE profile_id=?').bind(p.id).first():null;
 if(path==='/api/login'){
   const match=equal(await verifier(password,c?.salt||'00000000000000000000000000000000',pepper),c?.verifier||'0'.repeat(64));
   if(!c||!match)return fail('Incorrect sign-in details.',401);if(await suspended(db,p.id))return fail('This account is suspended. Contact the DevChat administrator.',403);
   await db.prepare('DELETE FROM auth_attempts WHERE key=?').bind(await digest(accountKey)).run();
   return newSession(db,p.id,{profile:await ownProfile(db,p.id)});
 }
 const code=clean(b.recoveryCode,80).replace(/[\s-]/g,'').toLowerCase();
 if(!/^[a-f0-9]{32}$/.test(code)||!c||!equal(await digest(code),c.recovery_hash))return fail('Incorrect account or recovery code.',401);
 if(await suspended(db,p.id))return fail('This account is suspended. Contact the DevChat administrator.',403);
 const d=await credentialData(password,pepper);
 // Conditional update prevents reusing the same recovery code concurrently.
 const result=await db.prepare('UPDATE credentials SET salt=?,verifier=?,recovery_hash=?,updated_at=? WHERE profile_id=? AND recovery_hash=? RETURNING profile_id').bind(d.salt,d.verifier,d.recoveryHash,Date.now(),p.id,c.recovery_hash).first();
 if(!result)return fail('This recovery code has already been used.',409);
 await db.batch([db.prepare('DELETE FROM sessions WHERE profile_id=?').bind(p.id),db.prepare('DELETE FROM push_subscriptions WHERE profile_id=?').bind(p.id),db.prepare('DELETE FROM email_tokens WHERE profile_id=?').bind(p.id)]);
 await db.prepare('DELETE FROM auth_attempts WHERE key=?').bind(await digest(accountKey)).run();
 return newSession(db,p.id,{profile:await ownProfile(db,p.id),recoveryCode:d.recoveryCode});
}
