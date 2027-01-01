// Optional proof of phone ownership. Never use it for login, recovery or search.
function smsConfigured(env){
 return !!(env.DEVCHAT_TEST_SMS?.send||(
   /^VA[a-f0-9]{32}$/i.test(env.TWILIO_VERIFY_SERVICE_SID)&&
   /^SK[a-f0-9]{32}$/i.test(env.TWILIO_API_KEY_SID)&&env.TWILIO_API_KEY_SECRET));
}
async function verifySMS(env,action,fields){
 if(env.DEVCHAT_TEST_SMS?.send)return env.DEVCHAT_TEST_SMS.send(action,fields);
 const base='https://verify.twilio.com/v2/Services/'+env.TWILIO_VERIFY_SERVICE_SID;
 const r=await fetch(base+'/'+action,{
   method:'POST',redirect:'error',signal:AbortSignal.timeout(9000),
   headers:{authorization:'Basic '+btoa(env.TWILIO_API_KEY_SID+':'+env.TWILIO_API_KEY_SECRET)},
   body:new URLSearchParams(fields)
 });
 if(action==='VerificationCheck'&&[400,404].includes(r.status))return {};
 if(!r.ok)throw Error('sms_unavailable');
 return r.json();
}
async function phoneHash(env,number){
 const key=await crypto.subtle.importKey('raw',encoder.encode(env.DEVCHAT_AUTH_PEPPER),{name:'HMAC',hash:'SHA-256'},false,['sign']);
 return hex(await crypto.subtle.sign('HMAC',key,encoder.encode('devchat:phone:v1:'+number)));
}
async function phoneRoute(request,env,url,auth){
 const path=url.pathname,db=env.DB,{id,hash}=auth;
 if(path==='/api/phone'&&request.method==='GET'){
   const row=await db.prepare('SELECT last_four FROM verified_phones WHERE profile_id=?').bind(id).first();
   return json({available:smsConfigured(env),ending:row?.last_four||null});
 }
 if(!['/api/phone/request','/api/phone/confirm','/api/phone/remove'].includes(path)||request.method!=='POST')return null;
 const b=await input(request);
 if(path.endsWith('/remove')){
   await db.batch([db.prepare('DELETE FROM phone_challenges WHERE profile_id=?').bind(id),
     db.prepare('DELETE FROM verified_phones WHERE profile_id=?').bind(id)]);
   return json({ok:true});
 }
 if(!smsConfigured(env)||!env.DEVCHAT_AUTH_PEPPER)return fail('Text verification is unavailable right now.',503);
 if(path.endsWith('/request')){
   const number=typeof b.phone==='string'?b.phone.trim().replace(/[ ()-]/g,''):'';
   if(!/^\+[1-9]\d{7,14}$/.test(number))return fail('Include your country code, for example +260 followed by your number.');
   const key=await phoneHash(env,number);
   const ip=request.headers.get('cf-connecting-ip')||'unknown';
   if(!await limit(db,'sms:minute:'+id,1,60000)||!await limit(db,'sms:user:'+id,3,HOUR)||
      !await limit(db,'sms:ip:'+ip,8,HOUR)||!await limit(db,'sms:phone:'+key,3,HOUR)||
      !await limit(db,'sms:total',50,24*HOUR))return fail('Too many text requests. Try again later.',429);
   let result;
   try{result=await verifySMS(env,'Verifications',{To:number,Channel:'sms'})}catch{}
   if(result?.status!=='pending'||!/^VE[a-f0-9]{32}$/i.test(result.sid))return fail('Could not send the code. Try again later.',503);
   await db.prepare('INSERT OR REPLACE INTO phone_challenges(profile_id,session_hash,phone_hash,last_four,provider_sid,expires_at) VALUES(?,?,?,?,?,?)')
     .bind(id,hash,key,number.slice(-4),result.sid,Date.now()+600000).run();
   return json({ok:true});
 }
 const code=typeof b.code==='string'?b.code.trim():'';
 if(!/^\d{4,10}$/.test(code))return fail('Enter the numeric code from the text.');
 if(!await limit(db,'sms:check:'+id,5,600000))return fail('Too many attempts. Request a new code later.',429);
 const challenge=await db.prepare('SELECT provider_sid,phone_hash FROM phone_challenges WHERE profile_id=? AND session_hash=? AND expires_at>?').bind(id,hash,Date.now()).first();
 if(!challenge)return fail('Request a new code on this device.',401);
 let result;
 try{result=await verifySMS(env,'VerificationCheck',{VerificationSid:challenge.provider_sid,Code:code})}
 catch{return fail('Could not check the code. Try again later.',503)}
 if(result.status!=='approved'||result.sid!==challenge.provider_sid||!result.to||await phoneHash(env,result.to)!==challenge.phone_hash)
   return fail('Invalid or expired code.',401);
 const row=await db.prepare('DELETE FROM phone_challenges WHERE profile_id=? AND session_hash=? AND provider_sid=? AND expires_at>? RETURNING phone_hash,last_four')
   .bind(id,hash,result.sid,Date.now()).first();
 if(!row)return fail('Request a new code.',401);
 try{
   await db.prepare('INSERT INTO verified_phones(profile_id,phone_hash,last_four,verified_at) VALUES(?,?,?,?) ON CONFLICT(profile_id) DO UPDATE SET phone_hash=excluded.phone_hash,last_four=excluded.last_four,verified_at=excluded.verified_at')
     .bind(id,row.phone_hash,row.last_four,Date.now()).run();
 }catch(e){
   if(/verified_phones.phone_hash/i.test(e.message))return fail('This number is already linked to another account.',409);
   throw e;
 }
 return json({ending:row.last_four});
}
