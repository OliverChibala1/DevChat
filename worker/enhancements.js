// Browser-side release features. No private service credentials are shipped to the client.
let features={emailReady:false,pushPublicKey:null,turnReady:false,callsReady:false},isAdmin=false,offlineEnabled=false,queueBusy=false,queueRows=[],queueDbPromise=null,reportDraft=null,adminView='open',callSession=null,callPollBusy=false,incomingBusy=false,vaultSession=null,vaultMode='unlock',vaultWrite=Promise.resolve(),vaultSelected=null;
function configureFeatures(c){features={...features,...c};show('emailRecoveryOpen',!!features.emailReady)}
function clearFeatureView(){vaultSession=null;vaultSelected=null;if($('vaultDialog').open)$('vaultDialog').close();isAdmin=false;offlineEnabled=false;queueRows=[];reportDraft=null;show('queueBar',false);show('adminSection',false);$('queueList').replaceChildren();$('adminReports').replaceChildren();text('accountId','');$('emailResetCode').value='';$('emailNewPassword').value='';$('verifyCode').value=''}
async function loadFeatures(){
 const epoch=authEpoch,current=me?.account_id;
 try{configureFeatures(await api('config'))}catch{}
 if(epoch!==authEpoch||!me)return;
 try{offlineEnabled=!!current&&localStorage.getItem('devchat-offline:'+current)==='yes'}catch{offlineEnabled=false}
 try{const v=await api('admin/status');if(epoch===authEpoch)isAdmin=v.admin}catch{}
 if(epoch!==authEpoch||!me)return;
 refreshFeatureSettings();await loadQueue();flushQueue();pollIncoming();checkVaultAvailability();
}
function refreshFeatureSettings(){
 if(!me)return;
 text('emailStatus',me.email_verified?'Verified':features.emailReady?'Not verified':'Email service not configured');
 $('verifyEmail').disabled=!!me.email_verified||!features.emailReady;text('verifyEmail',me.email_verified?'Verified':'Verify');
 text('accountId',me.account_id||'Unavailable');show('adminSection',isAdmin);
 text('toggleOffline',offlineEnabled?'Disable':'Enable');
 $('toggleOffline').disabled=!me.account_id||!('indexedDB' in window)||!crypto.subtle;
 updatePushStatus();refreshVaultSettings();
}
function safeAuthDialog(){if($('emailRecoveryDialog').open)$('emailRecoveryDialog').close()}
$('emailRecoveryOpen').onclick=()=>{
 $('resetHandle').value=$('handle').value;$('resetEmail').value=$('accountEmail').value;$('emailResetCode').value='';$('emailNewPassword').value='';show('emailResetConfirm',false);text('emailResetStatus','');$('emailRecoveryDialog').showModal();
};
$('emailResetRequest').onsubmit=async e=>{e.preventDefault();const btn=$('requestResetCode');btn.disabled=true;text('emailResetStatus','');
 try{const v=await api('email/reset-request',{handle:$('resetHandle').value,email:$('resetEmail').value});text('emailResetStatus',v.message);show('emailResetConfirm',true)}catch(e){text('emailResetStatus',e.message)}finally{btn.disabled=false}
};
$('emailResetConfirm').onsubmit=async e=>{e.preventDefault();const btn=$('confirmResetCode');btn.disabled=true;
 try{const v=await api('email/reset-confirm',{handle:$('resetHandle').value,email:$('resetEmail').value,code:$('emailResetCode').value,password:$('emailNewPassword').value});$('emailResetCode').value='';$('emailNewPassword').value='';safeAuthDialog();enterApp(v.profile);recovery(v.recoveryCode);toast('Password reset.')}catch(e){text('emailResetStatus',e.message)}finally{btn.disabled=false}
};
$('verifyEmail').onclick=()=>{if(!me||!features.emailReady)return;$('verifyCode').value='';text('verifyTarget','Send a verification code to '+me.email+'.');text('verifyStatus','');$('verifyDialog').showModal()};
$('sendVerifyCode').onclick=async()=>{const btn=$('sendVerifyCode');btn.disabled=true;try{const v=await api('email/verify-request',{});text('verifyStatus',v.message)}catch(e){text('verifyStatus',e.message)}finally{btn.disabled=false}};
$('verifyForm').onsubmit=async e=>{e.preventDefault();const btn=$('confirmVerifyCode');btn.disabled=true;try{const v=await api('email/verify-confirm',{code:$('verifyCode').value});if(me&&v.profile.account_id===me.account_id){me=v.profile;refreshFeatureSettings();$('verifyDialog').close();toast('Email verified.')}}catch(e){text('verifyStatus',e.message)}finally{btn.disabled=false}};
$('copyAccountId').onclick=()=>{if(me?.account_id)copy(me.account_id,'Account ID copied.')};

// Reports are opt-in and contain only the selected message excerpt, not a whole conversation.
function openReport(peer,mid=0){
 if(!me)return;reportDraft={peer,message_id:mid};$('reportReason').value='';$('reportDetails').value='';text('reportStatus','');text('reportContext',mid?'Report the selected received message.':'Report the user @'+peer+'.');
 if($('peerDialog').open)$('peerDialog').close();$('reportDialog').showModal();
}
$('reportUser').onclick=()=>{if(selected&&!selected.group)openReport(selected.handle)};
$('reportForm').onsubmit=async e=>{e.preventDefault();if(!reportDraft)return;const btn=$('submitReport');btn.disabled=true;text('reportStatus','');
 try{await api('report',{...reportDraft,reason:$('reportReason').value,details:$('reportDetails').value});reportDraft=null;$('reportDialog').close();toast('Report sent to moderation.')}catch(e){text('reportStatus',e.message)}finally{btn.disabled=false}
};
async function loadAdmin(view=adminView){
 if(!isAdmin)return;adminView=view;$('adminOpenTab').classList.toggle('active',view==='open');$('adminResolvedTab').classList.toggle('active',view==='resolved');text('adminStatus','Loading reports…');const list=$('adminReports');list.replaceChildren();
 try{
   const v=await api('admin/reports?status='+view);if(!isAdmin)return;text('adminStatus',v.reports.length+' '+view+' report'+(v.reports.length!==1?'s':''));
   for(const r of v.reports){const card=el('div','reportCard');card.append(el('h3','',r.reason.replace(/-/g,' ')+' · @'+r.target_handle),el('p','small','Reported by @'+r.reporter_handle+' · '+r.context+' · '+new Date(r.created_at).toLocaleString()));if(r.details)card.append(el('p','',r.details));if(r.excerpt)card.append(el('blockquote','',r.excerpt));const actions=el('div','reportActions');
     const add=(action,label,style)=>{const b=el('button',style,label);b.type='button';b.onclick=async()=>{if(action!=='resolve'&&!confirm(label+' @'+r.target_handle+'?'))return;b.disabled=true;try{await api('admin/action',{report:r.id,action});await loadAdmin();toast('Moderation action recorded.')}catch(e){text('adminStatus',e.message)}finally{b.disabled=false}};actions.append(b)};
     if(r.status==='open')add('resolve','Resolve','secondary');if(r.suspended)add('unsuspend','Restore access','secondary');else add('suspend','Suspend account','secondary danger');card.append(actions);list.append(card);
   }
   if(!v.reports.length)list.append(el('p','','No reports to review.'));
 }catch(e){text('adminStatus',e.message)}
}
$('adminOpen').onclick=()=>{if(isAdmin){$('adminDialog').showModal();loadAdmin('open')}};
$('adminOpenTab').onclick=()=>loadAdmin('open');$('adminResolvedTab').onclick=()=>loadAdmin('resolved');$('reloadReports').onclick=()=>loadAdmin();

// Browser push uses a VAPID public key. Notifications contain no sender names or message bodies.
function pushSupported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window&&!!features.pushPublicKey}
async function updatePushStatus(){
 const epoch=authEpoch,button=$('togglePush');button.disabled=!pushSupported();
 if(!pushSupported()){text('pushStatus',features.pushPublicKey?'Not supported in this browser':'Server not configured');text('togglePush','Enable');return}
 try{const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager.getSubscription();if(epoch!==authEpoch)return;text('togglePush',sub?'Disable':'Enable');text('pushStatus',sub?'Enabled on this browser':Notification.permission==='denied'?'Blocked in browser settings':'Disabled');button.disabled=!sub&&Notification.permission==='denied'}catch{if(epoch===authEpoch)text('pushStatus','Unavailable in this browser')}
}
function publicKeyBytes(s){const raw=atob(s.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-s.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0))}
async function disablePush(){
 if(!('serviceWorker' in navigator))return;const reg=await navigator.serviceWorker.getRegistration(),sub=reg&&await reg.pushManager?.getSubscription();if(!sub)return;
 try{await api('push/unsubscribe',{endpoint:sub.endpoint})}finally{await sub.unsubscribe()}
}
$('togglePush').onclick=async()=>{
 const btn=$('togglePush');btn.disabled=true;try{
   const registration=await navigator.serviceWorker.ready,existing=await registration.pushManager.getSubscription();
   if(existing){await disablePush();toast('Notifications disabled.')}
   else{if(await Notification.requestPermission()!=='granted')throw Error('Notification permission was not granted.');const sub=await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKeyBytes(features.pushPublicKey)});try{await api('push/subscribe',{endpoint:sub.endpoint})}catch(e){await sub.unsubscribe();throw e}toast('Notifications enabled.')}
 }catch(e){toast(e.message)}finally{await updatePushStatus()}
};

// Opt-in, per-account encrypted local outbox. It stores only pending text/code;
// the non-extractable browser key is not a substitute for end-to-end chat encryption.
function openQueueDb(){
 if(queueDbPromise)return queueDbPromise;
 queueDbPromise=new Promise((resolve,reject)=>{const r=indexedDB.open('devchat-local-v2',2);r.onupgradeneeded=()=>{const db=r.result;if(!db.objectStoreNames.contains('keys'))db.createObjectStore('keys',{keyPath:'account'});if(!db.objectStoreNames.contains('queue')){const q=db.createObjectStore('queue',{keyPath:'client_id'});q.createIndex('account','account')}if(!db.objectStoreNames.contains('vaults'))db.createObjectStore('vaults',{keyPath:'account'})};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('Offline storage is unavailable.'))});
 return queueDbPromise;
}
function idbRequest(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)})}
function idbWrite(db,store,fn){return new Promise((resolve,reject)=>{const tx=db.transaction(store,'readwrite');fn(tx.objectStore(store));tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Storage write aborted'))})}
async function queueKey(db,account,create=true){
 let row=await idbRequest(db.transaction('keys').objectStore('keys').get(account));if(row?.key)return row.key;if(!create)return null;
 const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 try{await idbWrite(db,'keys',s=>s.add({account,key}))}catch{row=await idbRequest(db.transaction('keys').objectStore('keys').get(account));if(row?.key)return row.key;throw Error('Could not save offline key.')}
 return key;
}
async function readLocalQueue(account){
 const db=await openQueueDb(),records=await idbRequest(db.transaction('queue').objectStore('queue').index('account').getAll(account)),key=await queueKey(db,account,false);
 const rows=[];
 for(const r of records){
   try{if(!key)throw Error('Missing local key');const clear=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:new TextEncoder().encode(account+':'+r.client_id)},key,r.cipher);const v=JSON.parse(new TextDecoder().decode(clear));rows.push({...r,...v})}catch{rows.push({...r,body:'Encrypted local message cannot be recovered.',peer:'Unavailable',failed:'Local storage key unavailable'})}
 }
 return rows.sort((a,b)=>a.created_at-b.created_at);
}
async function enqueueMessage(message){
 const account=me?.account_id;if(!account||!offlineEnabled)throw Error('Offline storage is disabled.');return enqueueFor(account,message);
}
async function enqueueFor(account,message){
 const db=await openQueueDb(),rows=await idbRequest(db.transaction('queue').objectStore('queue').index('account').getAll(account));
 if(rows.length>=100&&!rows.some(r=>r.client_id===message.client_id))throw Error('Offline queue is full.');
 const key=await queueKey(db,account),iv=crypto.getRandomValues(new Uint8Array(12)),clear=new TextEncoder().encode(JSON.stringify({peer:message.peer,body:message.body,kind:message.kind}));
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(account+':'+message.client_id)},key,clear);
 await idbWrite(db,'queue',s=>s.put({account,client_id:message.client_id,created_at:Date.now(),iv,cipher,failed:null}));
 if(me?.account_id===account)await loadQueue();
}
async function removeQueued(account,id){
 const db=await openQueueDb(),row=await idbRequest(db.transaction('queue').objectStore('queue').get(id));if(row?.account===account)await idbWrite(db,'queue',s=>s.delete(id))
}
async function clearQueue(account){
 const db=await openQueueDb(),rows=await idbRequest(db.transaction('queue').objectStore('queue').index('account').getAll(account));
 await idbWrite(db,'queue',s=>{for(const r of rows)s.delete(r.client_id)});await idbWrite(db,'keys',s=>s.delete(account));
}
async function markFailed(account,id,reason){
 const db=await openQueueDb(),row=await idbRequest(db.transaction('queue').objectStore('queue').get(id));if(row?.account===account){row.failed=reason;await idbWrite(db,'queue',s=>s.put(row))}
}
function renderQueue(){
 const count=queueRows.length;show('queueBar',count>0);text('queueText',count+' message'+(count!==1?'s':'')+' waiting to sync');
 if(!$('queueDialog').open)return;const list=$('queueList');list.replaceChildren();
 for(const r of queueRows){const row=el('div','queueItem'),info=el('div');info.append(el('strong','',r.peer.startsWith('group:')?'Project group':'@'+r.peer),el('span','',r.body.slice(0,190)),el('span','',r.failed?'Needs review: '+r.failed:'Waiting for connection'));const remove=el('button','textBtn','Remove');remove.type='button';remove.onclick=async()=>{const account=me?.account_id;if(!account)return;if(confirm('Remove this queued message?')){await removeQueued(account,r.client_id);await loadQueue()}};row.append(info,remove);list.append(row)}
 if(!count)list.append(el('p','','No messages are waiting.'));
}
async function loadQueue(){
 const epoch=authEpoch,account=me?.account_id;if(!account||!('indexedDB' in window))return;
 try{const rows=await readLocalQueue(account);if(epoch===authEpoch){queueRows=rows;renderQueue()}}catch{if(epoch===authEpoch){queueRows=[];show('queueBar',false)}}
}
async function flushQueue(manual=false){
 if(!me?.account_id||queueBusy||!navigator.onLine||!('indexedDB' in window)||!queueRows.length&&!manual)return;
 const account=me.account_id,epoch=authEpoch;queueBusy=true;
 try{const rows=await readLocalQueue(account);for(const r of rows){
   if(epoch!==authEpoch||me?.account_id!==account)break;if(r.failed&&!manual||r.peer==='Unavailable')continue;
   try{await api('send',{peer:r.peer,body:r.body,kind:r.kind,client_id:r.client_id});await removeQueued(account,r.client_id)}
   catch(e){if(e.status===400||e.status===403||e.status===404||e.status===409)await markFailed(account,r.client_id,e.message);else break}
 }if(epoch===authEpoch){await loadQueue();if(manual)text('queueStatus',queueRows.length?'Some messages need another attempt or review.':'All queued messages synced.');refreshChats();refreshThread(true)}}
 catch(e){if(manual)text('queueStatus','Offline storage is unavailable.')}finally{queueBusy=false}
}
function queueDialog(){text('queueStatus','');$('queueDialog').showModal();loadQueue()}
$('queueOpen').onclick=$('settingsQueue').onclick=queueDialog;$('retryQueue').onclick=async()=>{if(!navigator.onLine){text('queueStatus','Reconnect to sync pending messages.');return}text('queueStatus','Syncing…');await flushQueue(true)};
$('toggleOffline').onclick=async()=>{
 const account=me?.account_id;if(!account)return;
 try{if(offlineEnabled){await loadQueue();if(queueRows.length&&!confirm('Disable offline queue and discard unsent local messages?'))return;await clearQueue(account);localStorage.removeItem('devchat-offline:'+account);offlineEnabled=false;await loadQueue()}
 else{await queueKey(await openQueueDb(),account);localStorage.setItem('devchat-offline:'+account,'yes');offlineEnabled=true;toast('Offline text and code queue enabled on this device.')}refreshFeatureSettings()}catch{toast('Offline storage is not available on this device.')}
};
async function beforeSignOut(){
 const account=me?.account_id;if(account&&'indexedDB' in window){
   try{const rows=await readLocalQueue(account);if(rows.length&&!confirm('Signing out will discard '+rows.length+' unsent local message(s). Continue?'))throw Error('Sign-out cancelled.');await clearQueue(account);await removeVault(account);localStorage.removeItem('devchat-offline:'+account)}catch(e){throw Error(e.message==='Sign-out cancelled.'?e.message:'Unable to clear offline data. Retry or clear this site’s storage before sharing this device.')}
 }
 if(callSession)await finishCall(true);
 try{await disablePush()}catch{}
}

// WebRTC calling. Calls use peer-to-peer encrypted media transport, but this is not
// a claim of end-to-end encrypted DevChat chat messages. Configure TURN for reliability.
function setCallDisplay(s){
 text('callName',s.peer.name||s.peer.handle);text('callMode',s.mode==='video'?'Video call':'Voice call');text('callState',s.state);
 text('callAvatar',initials(s.peer.name||s.peer.handle));show('callIncoming',s.incoming&&!s.accepting&&!s.pc);show('callControls',!s.incoming||s.accepting||!!s.pc);
 show('cameraCall',s.mode==='video');$('callVisual').classList.toggle('hasVideo',s.mode==='video'&&!!s.stream);
 $('muteCall').disabled=!s.stream;$('cameraCall').disabled=!s.stream;
 text('muteCall','Mute');$('muteCall').setAttribute('aria-pressed','false');text('cameraCall','Camera off');$('cameraCall').setAttribute('aria-pressed','false');
 text('callHint',features.turnReady?'Connection uses your configured call relay when needed.':'Some networks require a configured TURN relay; calls may not connect.');
 if(!$('callDialog').open)$('callDialog').showModal();
}
function endLocalCall(){
 const s=callSession;callSession=null;if(!s)return;
 s.ended=true;for(const t of s.stream?.getTracks()||[])t.stop();if(s.pc){s.pc.onconnectionstatechange=null;s.pc.onicecandidate=null;s.pc.ontrack=null;try{s.pc.close()}catch{}}
 for(const id of ['localVideo','remoteVideo','remoteAudio'])$(id).srcObject=null;
 if($('callDialog').open)$('callDialog').close();
}
async function finishCall(sendSignal,decline=false){
 const s=callSession;if(!s)return;const id=s.id;endLocalCall();if(sendSignal&&id)try{await api('calls/end?id='+encodeURIComponent(id),{decline})}catch{}
}
async function sendIce(s,candidate){
 if(callSession!==s||s.ended)return;
 if(!s.id){s.localCandidates.push(candidate);return}
 try{await api('calls/candidate?id='+encodeURIComponent(s.id),{candidate})}catch{}
}
async function prepareCall(s){
 if(!navigator.mediaDevices?.getUserMedia||!('RTCPeerConnection' in window))throw Error('Calls require a supported browser over HTTPS.');
 const config=await api('calls/ice');if(callSession!==s)throw Error('Call cancelled.');
 const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:s.mode==='video'?{width:{ideal:640},height:{ideal:480},facingMode:'user'}:false});
 if(callSession!==s){stream.getTracks().forEach(t=>t.stop());throw Error('Call cancelled.')}
 s.stream=stream;const pc=new RTCPeerConnection({iceServers:config.iceServers});s.pc=pc;
 for(const track of stream.getTracks())pc.addTrack(track,stream);
 if(s.mode==='video'){$('localVideo').srcObject=stream;$('localVideo').play().catch(()=>{})}
 const remoteStream=new MediaStream();const media=$(s.mode==='video'?'remoteVideo':'remoteAudio');media.srcObject=remoteStream;
 pc.ontrack=e=>{if(callSession!==s)return;for(const t of e.streams[0]?.getTracks()||[e.track])if(!remoteStream.getTracks().some(x=>x.id===t.id))remoteStream.addTrack(t);media.play().catch(()=>{text('callHint','Sound did not autoplay. Tap the call window to resume playback.')})};
 pc.onicecandidate=e=>{if(e.candidate)sendIce(s,e.candidate.toJSON())};
 pc.onconnectionstatechange=()=>{if(callSession!==s)return;if(pc.connectionState==='connected'){text('callState','Connected');text('callHint','Call in progress.')}else if(pc.connectionState==='failed'){toast('Call could not connect. A TURN relay may be needed.');finishCall(true)}else if(pc.connectionState==='disconnected')text('callState','Reconnecting…')};
 setCallDisplay(s);return pc;
}
$('callVisual').onclick=()=>{for(const x of ['remoteVideo','remoteAudio'])if($(x).srcObject)$(x).play().catch(()=>{})};
async function startCall(mode){
 if(!selected||selected.group||selected.handle===me?.handle||blocked||unavailable||voiceSession||callSession)return;
 const s={peer:{handle:selected.handle,name:selected.name},mode,state:'Preparing call…',incoming:false,id:null,pc:null,localCandidates:[],remoteCandidates:[],after:0,ended:false};callSession=s;setCallDisplay(s);
 try{const pc=await prepareCall(s),offer=await pc.createOffer();await pc.setLocalDescription(offer);if(callSession!==s)return;
   // Use the original offer, not the growing ICE candidate SDP, and trickle candidates separately.
   const data=await api('calls/start',{peer:s.peer.handle,mode,offer:{type:offer.type,sdp:offer.sdp}});if(callSession!==s){api('calls/end?id='+data.call.id,{}).catch(()=>{});return}
   s.id=data.call.id;s.state='Ringing…';text('callState',s.state);for(const c of s.localCandidates.splice(0))await sendIce(s,c);
 }catch(e){if(callSession===s){toast(e.name==='NotAllowedError'?'Microphone or camera permission was denied.':e.message);await finishCall(true)}}
}
async function pollIncoming(){
 if(!me||callSession||incomingBusy||document.visibilityState!=='visible'||voiceSession||!navigator.onLine)return;
 const epoch=authEpoch;incomingBusy=true;try{const v=await api('calls/incoming');if(v.call&&epoch===authEpoch&&!callSession){const call=v.call;callSession={id:call.id,peer:call.peer,mode:call.mode,state:'Incoming '+call.mode+' call',incoming:true,offer:call.offer,pc:null,localCandidates:[],remoteCandidates:[],after:0,ended:false};setCallDisplay(callSession)}}catch{}finally{incomingBusy=false}
}
$('acceptCall').onclick=async()=>{
 const s=callSession;if(!s?.incoming||s.accepting||s.pc)return;s.accepting=true;s.state='Connecting…';setCallDisplay(s);
 try{const pc=await prepareCall(s);await pc.setRemoteDescription(s.offer);const answer=await pc.createAnswer();await pc.setLocalDescription(answer);if(callSession!==s)return;await api('calls/answer?id='+s.id,{answer:{type:answer.type,sdp:answer.sdp}});if(callSession===s)await flushRemote(s)}catch(e){if(callSession===s){toast(e.name==='NotAllowedError'?'Microphone or camera permission was denied.':e.message);await finishCall(true)}}
};
async function flushRemote(s){if(!s.pc?.remoteDescription)return;for(const c of s.remoteCandidates.splice(0))try{await s.pc.addIceCandidate(c)}catch{}}
async function pollCall(){
 const s=callSession;if(!s?.id||callPollBusy||!navigator.onLine)return;callPollBusy=true;
 try{const v=await api('calls/status?id='+s.id+'&after='+s.after);if(callSession!==s)return;
 if(['ended','declined','expired'].includes(v.call.state)){toast(v.call.state==='declined'?'Call declined.':v.call.state==='expired'?'Call timed out.':'Call ended.');endLocalCall();return}
 if(v.call.answer&&!s.incoming&&s.pc&&!s.pc.remoteDescription){await s.pc.setRemoteDescription(v.call.answer);text('callState','Connecting…')}
 for(const c of v.candidates){s.after=Math.max(s.after,c.id);s.remoteCandidates.push(c.candidate)}
 await flushRemote(s);
 }catch(e){if(callSession===s&&[403,404,409].includes(e.status)){toast('Call is no longer available.');endLocalCall()}}finally{callPollBusy=false}
}
$('voiceCallBtn').onclick=()=>startCall('voice');$('videoCallBtn').onclick=()=>startCall('video');$('declineCall').onclick=()=>finishCall(true,true);$('hangUp').onclick=()=>finishCall(true);
$('muteCall').onclick=()=>{const tracks=callSession?.stream?.getAudioTracks()||[];if(tracks.length){const mute=tracks[0].enabled;for(const track of tracks)track.enabled=!mute;text('muteCall',mute?'Unmute':'Mute');$('muteCall').setAttribute('aria-pressed',String(mute))}};
$('cameraCall').onclick=()=>{const tracks=callSession?.stream?.getVideoTracks()||[];if(tracks.length){const off=tracks[0].enabled;for(const track of tracks)track.enabled=!off;text('cameraCall',off?'Camera on':'Camera off');$('cameraCall').setAttribute('aria-pressed',String(off))}};
$('callDialog').addEventListener('cancel',e=>{e.preventDefault();finishCall(true)});
window.addEventListener('pagehide',()=>{const id=callSession?.id;if(id)try{navigator.sendBeacon('/api/calls/end?id='+encodeURIComponent(id),new Blob(['{}'],{type:'application/json'}))}catch{}endLocalCall()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'){pollIncoming();flushQueue()}});
setInterval(()=>{if(me){pollIncoming();pollCall()}},2200);
setInterval(()=>{if(me&&queueRows.length)flushQueue()},10000);
// Cold-start offline history is explicitly opt-in and protected by a separate
// passphrase. Cache limits: 20 recent conversations, last 40 text/code items each.
async function vaultRecords(){if(!('indexedDB' in window))return [];const db=await openQueueDb();return idbRequest(db.transaction('vaults').objectStore('vaults').getAll())}
async function checkVaultAvailability(){try{show('offlineHistoryOpen',(await vaultRecords()).length>0)}catch{show('offlineHistoryOpen',false)}}
async function refreshVaultSettings(){
 if(!me?.account_id)return;const account=me.account_id;
 try{const db=await openQueueDb(),r=await idbRequest(db.transaction('vaults').objectStore('vaults').get(account));if(me?.account_id!==account)return;
 const unlocked=vaultSession?.account===account;text('vaultStatus',unlocked?'Unlocked; recent text and code sync to this device.':r?'Locked; unlock to refresh the cache.':'Not set up.');text('vaultOpen',unlocked?'View':r?'Unlock':'Set up');show('vaultDelete',!!r);
 }catch{text('vaultStatus','Not available in this browser');$('vaultOpen').disabled=true}
}
async function removeVault(account){if(vaultSession?.account===account){vaultSession=null;vaultSelected=null}await vaultWrite;const db=await openQueueDb();await idbWrite(db,'vaults',s=>s.delete(account));checkVaultAvailability()}
function vaultPeer(p){return {handle:p.handle,name:display(p),group:!!p.group}}
function vaultMessages(rows){return rows.slice(-40).map(m=>({id:m.id,kind:m.kind,body:m.kind==='text'||m.kind==='code'?m.body:m.kind==='file'?'File — connect to download':'Voice message — connect to play',outgoing:!!m.outgoing,sender_name:m.sender_name,created_at:m.created_at}))}
function cacheVault(includeThread=false){
 const s=vaultSession;if(!s||!me||s.account!==me.account_id)return;
 const snap=s.snapshot;snap.name=me.name;snap.handle=me.handle;
 const list=chats.length?chats.slice(0,20).map(vaultPeer):snap.chats.slice(0,20);
 if(includeThread&&selected){const peer=vaultPeer(selected);if(!list.some(p=>p.handle===peer.handle)){list.unshift(peer);list.splice(20)}Object.defineProperty(snap.threads,selected.handle,{value:vaultMessages(threadRows),enumerable:true,writable:true,configurable:true})}
 snap.chats=list;const allowed=new Set(list.map(c=>c.handle));for(const id of Object.keys(snap.threads))if(!allowed.has(id))delete snap.threads[id];
 const signature=JSON.stringify(snap);if(s.signature===signature)return;s.signature=signature;const snapshot=structuredClone(snap);
 vaultWrite=vaultWrite.catch(()=>{}).then(async()=>{if(vaultSession!==s)return;const encrypted=await sealVault(s.key,s.account,snapshot);if(vaultSession!==s)return;await idbWrite(await openQueueDb(),'vaults',store=>store.put({account:s.account,handle:snap.handle,salt:s.salt,...encrypted,updated:Date.now()}));s.updated=Date.now()}).catch(()=>{if(vaultSession===s){s.signature=null;text('vaultStatus','Unable to update local history.')}})
}
function vaultOpenMode(mode,handle=''){
 vaultMode=mode;vaultSelected=null;text('vaultFormStatus','');$('vaultHandle').value=handle;$('vaultPass').value='';$('vaultConfirm').value='';show('vaultContent',false);show('vaultForm',true);
 show('vaultHandleLabel',!me);$('vaultHandle').required=!me;$('vaultHandle').readOnly=!!me;
 show('vaultConfirmLabel',mode==='create');$('vaultConfirm').required=mode==='create';
 text('vaultIntro',mode==='create'?'Choose a separate device-only passphrase. DevChat saves recent text and code encrypted on this device. The passphrase cannot be recovered. Signing out clears the vault.':'Enter your offline passphrase to open the local history. Online authentication is still required to receive or send messages to other devices.');
 text('vaultSubmit',mode==='create'?'Create offline vault':'Unlock offline vault');
 if(!$('vaultDialog').open)$('vaultDialog').showModal();
}
$('offlineHistoryOpen').onclick=()=>vaultOpenMode('unlock');
$('vaultOpen').onclick=async()=>{if(!me)return;if(vaultSession?.account===me.account_id){$('vaultDialog').showModal();renderVault();return}
 try{const db=await openQueueDb(),r=await idbRequest(db.transaction('vaults').objectStore('vaults').get(me.account_id));vaultOpenMode(r?'unlock':'create',me.handle)}catch{toast('Offline history is not available.')}
};
$('vaultDelete').onclick=async()=>{if(!me?.account_id||!confirm('Delete the encrypted offline history on this device?'))return;await removeVault(me.account_id);refreshVaultSettings();toast('Local history removed.')};
$('vaultForm').onsubmit=async e=>{
 e.preventDefault();const btn=$('vaultSubmit');btn.disabled=true;text('vaultFormStatus','');
 try{
   const pass=$('vaultPass').value,handle=me?.handle||$('vaultHandle').value.trim().toLowerCase().replace(/^@/,'');
   const records=await vaultRecords(),record=records.find(r=>me?r.account===me.account_id:r.handle===handle);
   if(vaultMode==='create'){
     if(!me?.account_id||record)throw Error('Sign in to set up a new offline vault.');if(pass!==$('vaultConfirm').value)throw Error('The passphrases do not match.');
     const salt=crypto.getRandomValues(new Uint8Array(16)),key=await deriveVaultKey(pass,salt);
     const s={account:me.account_id,salt,key,snapshot:{name:me.name,handle:me.handle,chats:[],threads:{}},updated:Date.now(),signature:null};
     vaultSession=s;await queueKey(await openQueueDb(),s.account);localStorage.setItem('devchat-offline:'+s.account,'yes');offlineEnabled=true;cacheVault(!!selected&&threadRows.length>0);await vaultWrite;if(!s.signature){vaultSession=null;throw Error('Unable to save the offline vault. Check device storage and try again.')}
   }else{
     if(!record)throw Error('No encrypted history found for this username.');
     const key=await deriveVaultKey(pass,record.salt),snapshot=await unsealVault(key,record.account,record.iv,record.cipher);
     if(snapshot.handle!==handle)throw Error('Incorrect offline passphrase.');
     vaultSession={account:record.account,salt:record.salt,key,snapshot,updated:record.updated,signature:JSON.stringify(snapshot)};
     if(me)cacheVault(!!selected&&threadRows.length>0);
   }
   $('vaultPass').value='';$('vaultConfirm').value='';checkVaultAvailability();refreshFeatureSettings();renderVault();
 }catch(e){text('vaultFormStatus',e.name==='OperationError'?'Incorrect offline passphrase.':e.message||'Unable to open offline history.')}finally{btn.disabled=false}
};
function renderVault(){
 const s=vaultSession;if(!s)return;show('vaultForm',false);show('vaultContent',true);text('vaultIntro','Local, read-only copy of recent text and code. Media requires an internet connection.');text('vaultUpdated','Last saved: '+new Date(s.updated).toLocaleString());
 const list=$('vaultChats');list.replaceChildren();const peers=s.snapshot.chats;
 for(const p of peers){const b=el('button','secondary'+(vaultSelected===p.handle?' active':''),p.name);b.type='button';b.onclick=()=>{vaultSelected=p.handle;renderVault()};list.append(b)}
 if(!peers.length)list.append(el('span','small','No cached conversations yet. Open a chat while connected to save its recent text and code.'));
 const thread=$('vaultThread');thread.replaceChildren();const p=peers.find(v=>v.handle===vaultSelected);
 show('vaultCompose',!!p);
 if(p){thread.append(el('h3','',p.name));const records=Object.hasOwn(s.snapshot.threads,p.handle)?s.snapshot.threads[p.handle]:[];if(!records.length)thread.append(el('p','small','No messages cached for this conversation.'));
 for(const m of records){const row=el('div','vaultMessage'+(m.outgoing?' own':''));row.append(el('strong','',m.outgoing?'You':m.sender_name||p.name),el(m.kind==='code'?'pre':'span','',m.body),el('small','',new Date(m.created_at).toLocaleString()));thread.append(row)}}
}
$('vaultCompose').onsubmit=async e=>{e.preventDefault();const s=vaultSession,body=$('vaultMessage').value.trim(),peer=vaultSelected;if(!s||!peer||!body)return;
 try{await enqueueFor(s.account,{peer,body,kind:'text',client_id:crypto.randomUUID()});$('vaultMessage').value='';text('vaultFormStatus','Message saved locally. It will send after you reconnect and sign in.');if(me?.account_id===s.account)flushQueue()}catch(e){text('vaultFormStatus',e.message)}
};
$('vaultDialog').addEventListener('close',()=>{if(!me){vaultSession=null;vaultSelected=null;$('vaultChats').replaceChildren();$('vaultThread').replaceChildren();$('vaultMessage').value=''}});
checkVaultAvailability();
init();
