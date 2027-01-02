'use strict';
const $=id=>document.getElementById(id);
const themeMedia=matchMedia('(prefers-color-scheme: dark)');
let themePreference='system';
try{const saved=localStorage.getItem('devchat-theme');if(['system','light','dark'].includes(saved))themePreference=saved}catch{}
function applyTheme(){
 const dark=themePreference==='dark'||themePreference==='system'&&themeMedia.matches;
 document.documentElement.dataset.theme=dark?'dark':'light';
 document.querySelector('meta[name="theme-color"]').content=dark?'#101827':'#f5f7fa';
 $('themeSelect').value=themePreference;
 $('authTheme').ariaLabel=$('authTheme').title=dark?'Switch to light mode':'Switch to dark mode';
}
function setTheme(value){if(!['system','light','dark'].includes(value))return;themePreference=value;try{localStorage.setItem('devchat-theme',value)}catch{}applyTheme()}
$('themeSelect').onchange=()=>setTheme($('themeSelect').value);
$('authTheme').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
if(themeMedia.addEventListener)themeMedia.addEventListener('change',applyTheme);else themeMedia.addListener(applyTheme);
applyTheme();

const icons={
 compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/>',
 smile:'<circle cx="12" cy="12" r="9"/><path d="M8 14q4 5 8 0M9 9v1m6-1v1"/>',
 folder:'<path d="M3 6q0-2 2-2h5l2 3h7q2 0 2 2v9q0 2-2 2H5q-2 0-2-2zM3 10h18"/>',
 pulse:'<path d="M2 12h5l3-9 4 18 3-9h5"/>',
 person:'<circle cx="12" cy="7" r="4"/><path d="M4 21v-2a8 6 0 0 1 16 0v2"/>',
 chat:'<path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H9l-5 3V7.5A4.5 4.5 0 0 1 8.5 3H16a4 4 0 0 1 4 4z"/><path d="M8 9h8M8 13h6"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4.5 4.5"/>',
 bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',
 settings:'<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .9 2.1-2.2 2.2-2.2-.9-1.4.6-.9 2.2h-3.2l-.9-2.2-1.4-.6-2.2.9-2.2-2.2.9-2.1-.6-1.5-2.2-.9V9.4l2.2-.9.6-1.4-.9-2.2 2.2-2.2 2.2.9L9.5 3l.9-2.2h3.2l.9 2.2 1.4.6 2.2-.9 2.2 2.2-.9 2.2.6 1.4 2.2.9v3.2l-2.2.9z" transform="translate(0 1) scale(1 .92)"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 userplus:'<circle cx="9" cy="8" r="3.5"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M19 8v8M15 12h8"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3"/>',
 shield:'<path d="M12 2 4 5v7c0 5 8 10 8 10s8-5 8-10V5z"/><path d="m8.5 12 2.2 2.2 4.8-4.8"/>',
 back:'<path d="m15 5-7 7 7 7"/>',
 dots:'<circle cx="5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="19" cy="12" r="1.4" fill="currentColor"/>',
 send:'<path d="m3 3 19 9-19 9 4-9zM7 12h15"/>',
 mic:'<rect x="9" y="2.5" width="6" height="12" rx="3"/><path d="M5.5 10.5v1.5a6.5 6.5 0 0 0 13 0v-1.5M12 18.5V22M8.5 22h7"/>',
 stop:'<rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none"/>',
 group:'<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2 20v-2a6 6 0 0 1 12 0v2M15 14a5 5 0 0 1 7 5v1"/>',
 attach:'<path d="m21 11-9 9a6 6 0 0 1-8.5-8.5L14 1.8a4 4 0 0 1 5.7 5.7L9 18a2 2 0 0 1-2.8-2.8L16 5.5"/>',
 code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6M14 4l-4 16"/>',
 phone:'<path d="M7 3 4 4c-1 1-1 4 0 7 2 5 5 8 10 10 3 1 6 1 7 0l1-3-5-3-2 2c-4-2-6-4-8-8l2-2z"/>',
 video:'<rect x="3" y="5" width="12" height="14" rx="2"/><path d="m15 10 6-4v12l-6-4"/>',
 flag:'<path d="M5 21V3m0 1c4-4 8 4 14 0v10c-6 4-10-4-14 0"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>'
};
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[e.dataset.icon]+'</svg>'});
const androidBuild=document.documentElement.classList.contains("android");
let voiceSession=null,historyExpanded=false,chatListSignature='',authMode='login',legacyProfile=null,legacyMigration=false,installPrompt=null,authEpoch=0;
let MAX_RECORD_MS=60000,MAX_RECORD_BYTES=512*1024,MAX_FILE_BYTES=512*1024;
let me=null,chats=[],selected=null,threadRows=[],hasMore=false,blocked=false,unavailable=false,loadingThread=false,fetchChatsBusy=false,sendBusy=false,toastTimer,readLast=0,threadSeq=0;
let codeMode=false,fileDraft=null,fileSending=false,chatFilter='all';const drafts=new Map(),retryIds=new Map();
const show=(e,v)=>$(e).classList.toggle('hidden',!v);
const text=(id,v)=>{$(id).textContent=v};
function toast(message){text('toast',message);show('toast',true);clearTimeout(toastTimer);toastTimer=setTimeout(()=>show('toast',false),2600)}
async function api(path,body,signal){const r=await fetch('/api/'+path,{signal,method:body===undefined?'GET':'POST',credentials:'same-origin',cache:'no-store',headers:body===undefined?{}:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let v;try{v=await r.json()}catch{throw Error('Could not reach DevChat. Please try again.')}if(!r.ok){const e=new Error(v.error||'Request failed');e.status=r.status;throw e}return v}
function durationText(ms,elapsed=false){const value=Math.max(0,Number(ms)||0);const seconds=elapsed?Math.floor(value/1000):value>0?Math.max(1,Math.round(value/1000)):0;return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}
function iconNode(name){const n=el('span','icon');n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[name]+'</svg>';return n}
function initials(name){return name.trim().split(/\s+/).slice(0,2).map(v=>v[0]?.toUpperCase()).join('')||'D'}
function avatar(el,p){el.classList.toggle('groupAvatar',!!p.group);if(p.group){const sig=p.handle+':'+p.avatar_version;if(el.dataset.avatarSig===sig)return;el.dataset.avatarSig=sig;el.replaceChildren(iconNode('group'));if(p.avatar_version){const img=document.createElement('img');img.alt='';img.src='/api/portrait?peer='+encodeURIComponent(p.handle)+'&v='+p.avatar_version;img.onerror=()=>el.replaceChildren(iconNode('group'));el.replaceChildren(img)}return}const own=p.handle===me?.handle,notes=own&&el.id!=='myAvatar'&&el.id!=='settingsAvatar'&&el.id!=='peerAvatar'&&el.id!=='profileViewAvatar';const sig=JSON.stringify([p.handle,p.name,p.avatar_version,notes]);if(el.dataset.avatarSig===sig)return;el.dataset.avatarSig=sig;const colors=['','blue','peach','teal','gold'];let hash=0;for(const c of p.handle)hash+=c.charCodeAt(0);el.classList.remove('blue','peach','teal','gold');if(colors[hash%5])el.classList.add(colors[hash%5]);el.textContent=notes?'✎':initials(p.name);if(p.avatar_version&&!notes){const img=document.createElement('img');img.alt='';img.src='/api/avatar/'+encodeURIComponent(p.handle)+'?v='+p.avatar_version;img.onerror=()=>{if(el.dataset.avatarSig===sig){img.remove();el.textContent=initials(p.name)}};el.replaceChildren(img)}}
function el(tag,cls,str){const node=document.createElement(tag);if(cls)node.className=cls;if(str!==undefined)node.textContent=str;return node}
function dateLabel(ms){const d=new Date(ms);return d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric',year:d.getFullYear()===new Date().getFullYear()?undefined:'numeric'})}
function time(ms){return new Date(ms).toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}
function listTime(ms){if(!ms)return '';const d=new Date(ms);return d.toDateString()===new Date().toDateString()?time(ms):d.toLocaleDateString(undefined,{month:'short',day:'numeric'})}
function display(p){return p.handle===me.handle?'Saved notes':p.name}
let presenceBusy=false,presenceLastAttempt=0,presenceReachable=true;
function presenceOnline(p){return !!p&&!p.group&&p.handle!==me?.handle&&presenceReachable&&navigator.onLine&&p.online===true}
function presenceLabel(p){
 if(!p||p.group)return '';
 if(!presenceReachable||!navigator.onLine)return '@'+p.handle;
 if(p.online===true)return 'Online';
 if(p.last_seen&&p.online!==true)return 'Last seen '+dateLabel(p.last_seen)+' · '+time(p.last_seen);
 return '@'+p.handle;
}
async function heartbeat(force=false){
 if(!me||!navigator.onLine||document.visibilityState!=='visible'||presenceBusy||!force&&Date.now()-presenceLastAttempt<25000)return;
 const epoch=authEpoch;presenceBusy=true;presenceLastAttempt=Date.now();
 try{await api('presence',{});if(authEpoch===epoch){presenceReachable=true}}
 catch{if(authEpoch===epoch){presenceReachable=false;chatListSignature='';renderChats();renderPeer()}}
 finally{presenceBusy=false}
}
function getChatRow(p,isSearch=false){const b=el('button','chatRow'+(p.handle===selected?.handle?' selected':''));b.type='button';const av=el('div','avatar');avatar(av,p);const wrap=el('div','avatarWrap');wrap.append(av);if(presenceOnline(p)){const dot=el('span','onlineDot');dot.title='Online';dot.setAttribute('aria-label','Online');wrap.append(dot)}const info=el('div','chatInfo');const top=el('div','chatLine');top.append(el('span','chatName',display(p)));if(p.created_at){const when=el('time','chatWhen',listTime(p.created_at));when.dateTime=new Date(p.created_at).toISOString();when.title=dateLabel(p.created_at);top.append(when)}const bottom=el('div','chatLine');bottom.append(el('span','preview',isSearch?((presenceOnline(p)?'Online · ':'')+'@'+(p.details?.username||p.handle)):(p.body?(p.outgoing&&p.handle!==me.handle?'You: ':'')+(p.kind==='voice'?'Voice message · '+durationText(p.audio_duration_ms):p.kind==='file'?'File · '+(p.attachment_name||p.body):p.kind==='code'?'Code snippet':p.body):p.handle===me.handle?'Your personal space':p.group?'Project group':p.details?.username?'@'+p.details.username:'Start a conversation')));if(p.unread&&p.handle!==selected?.handle)bottom.append(el('span','count',p.unread>99?'99+':String(p.unread)));info.append(top,bottom);b.append(wrap,info);b.onclick=()=>{if($('findDialog').open)$('findDialog').close();openThread(p)};decorateRow(b,p);return b}
function setChatFilter(value,clearSearch=false){
 if(!['all','unread','groups','online','favorites','projects','archived'].includes(value))return;
 chatFilter=value;if(clearSearch)$('filter').value='';
 document.querySelectorAll('[data-chat-filter]').forEach(b=>{const active=b.dataset.chatFilter===value;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active))});
 if(me){
   renderChats();$('chatList').scrollTop=0;
   const tab=document.querySelector('[data-chat-filter].active');
   if(tab)tab.scrollIntoView({inline:'nearest',block:'nearest'});
 }
}
function renderChats(){
 if(!me)return;
 const q=$('filter').value.trim().toLowerCase(),list=$('chatList');let rows=chats.slice();
 const stats=summarizeChats(chats,presenceOnline,me.handle);
 text('filterUnreadCount',String(stats.unread));text('overviewUnreadCount',String(stats.unread));text('overviewGroupCount',String(stats.groups));text('overviewOnlineCount',String(stats.online));
 text('dashboardGreeting','Welcome, '+(me.name||me.handle));
 if(!rows.some(c=>c.handle===me.handle))rows.push({...me});
 if(selected&&!rows.some(c=>c.handle===selected.handle))rows.unshift(selected);
 rows=filterDashboardChats(homeRows(rows),chatFilter,q,display,presenceOnline,me.handle);
 const titles={favorites:'Favorites',projects:'Projects',archived:'Archived',all:'Conversations',unread:'Unread conversations',groups:'Project groups',online:'Online conversations'};
 text('chatListTitle',titles[chatFilter]);text('chatCount',String(rows.length));
 const signature=JSON.stringify([q,chatFilter,selected?.handle,me.handle,me.name,chats.length,rows.map(p=>[p.handle,p.details?.username,p.name,p.body,p.kind,p.audio_duration_ms,p.attachment_name,p.member_count,p.avatar_version,p.created_at,p.outgoing,p.unread,p.muted,p.receipt,p.activity,presenceOnline(p)])]);
 if(signature===chatListSignature)return;chatListSignature=signature;list.replaceChildren();
 for(const p of rows)list.append(getChatRow(p));
 if(!rows.length){const empty={favorites:'No favorites yet.',projects:'No projects yet.',archived:'No archived chats',all:'No matching conversations.',unread:'No unread conversations.',groups:'No project groups. Create one to start collaborating.',online:'No conversations are currently showing online status.'};const state=el('div','emptyChats');
 state.append(iconNode(q?'search':'chat'),el('strong','',q?'No matching conversations':empty[chatFilter]));
 if(q)state.append(btn('Clear search',()=>{$('filter').value='';renderChats()},'textBtn'));
 else if(chatFilter==='archived')state.append(el('p','small','Hold a conversation and choose Archive to move it here.'),btn('View all chats',()=>setChatFilter('all'),'textBtn'));
 list.append(state)}
 else if(!chats.length&&!q&&chatFilter==='all')list.append(el('p','sideEmpty','Start your first conversation.'),actions(btn('Discover',()=>navigate('Discover'),'chip'),btn('Create project',groupDialog,'chip'),btn('Invite',inviteFriends,'chip')));
}
function connection(ok){if(presenceReachable!==ok){presenceReachable=ok;chatListSignature='';if(me){renderChats();renderPeer()}}$('connection').classList.toggle('offline',!ok);$('connection').replaceChildren(el('i',''),document.createTextNode(ok?' Online':navigator.onLine?' Unable to connect':' Offline'))}
let retryAfter=0,retryWait=0;
function resetRetry(){retryWait=retryAfter=0}
async function refreshChats(){if(!me||!navigator.onLine||fetchChatsBusy)return;const epoch=authEpoch;fetchChatsBusy=true;try{const v=await api('chats');if(epoch!==authEpoch||!me)return;resetRetry();chats=v.chats;refreshAlerts();window.devchatAndroid?.inbox();acknowledge();renderChats();connection(true);cacheVault()}catch(e){if(epoch===authEpoch){retryWait=Math.min(60000,retryWait*2||5000);retryAfter=Date.now()+retryWait;connection(false);if(e.status===401||e.status===403){toast(e.status===403?'Account access is unavailable.':'Your session expired. Sign in again.');showAuth()}}}finally{fetchChatsBusy=false}}
function renderPeer(){if(!selected)return;const canCall=features.callsReady&&!selected.group&&selected.handle!==me.handle;show('voiceCallBtn',canCall);show('videoCallBtn',canCall);avatar($('peerAvatar'),selected);text('peerName',display(selected));if(selected.group){$('peerStatus').classList.remove('online');text('peerStatus',(selected.member_count||0)+' members · Project group');show('peerOptions',true);return}const own=selected.handle===me.handle;const online=presenceOnline(selected);$('peerStatus').classList.toggle('online',online);text('peerStatus',own?'Your personal notebook':presenceLabel(selected));show('peerOptions',!own);if($('profileViewDialog').open&&!own)fillPeerProfile(selected)}
function renderMessages({scroll=false,keep=false}={}){
 const box=$('messages'),prevH=box.scrollHeight,prevTop=box.scrollTop,nearBottom=box.scrollHeight-box.scrollTop-box.clientHeight<100;
 const previous=new Map([...box.children].filter(n=>n.dataset.key).map(n=>[n.dataset.key,n])),desired=[];
 function item(key,factory){const n=previous.get(key)||factory();n.dataset.key=key;desired.push(n);return n}
 if(hasMore)item('older',()=>{const b=el('button','loadOlder','Load earlier messages');b.onclick=older;return b});
 if(!threadRows.length)item('empty',()=>{const empty=el('div','threadEmpty');empty.append(el('strong','',selected.handle===me.handle?'Make it your own.':'Say hello!'),el('span','',selected.handle===me.handle?'Save ideas, recordings, and reminders in this private chat.':'Share your first message to start collaborating.'));return empty});
 let lastDay='';
 for(const m of threadRows){
   if(isMarked(m,'hidden')||m.id<=prefs(selected.handle).cleared)continue;
   const day=dateLabel(m.created_at);if(day!==lastDay){item('day:'+day,()=>el('div','day',day));lastDay=day}
   if(m.id===firstUnread)item('unread',()=>el('div','day','Unread messages'));
   item('message:'+m.id+':'+JSON.stringify([m.edited,m.state,m.kind,m.flags,m.pinned,m.accepted,receipt(m),m.reply&&summaryOf(m.reply),isMarked(m,'stars')]),()=>{
     const row=el('div','messageWrap'+(m.outgoing?' outgoing':''));row.dataset.mid=m.id;
     const b=el('div','messageBubble'+(m.kind==='voice'?' voiceMessageBubble':m.kind==='code'?' codeMessage':m.kind==='file'?' fileMessage':''));
     if(selected.group&&!m.outgoing&&m.sender_name)b.append(el('span','senderName',m.sender_name));
     if(m.reply)b.append(quote(m));
     if(m.kind==='voice'){
       b.append(voicePlayer('/api/audio/'+(selected.group?'group/':'')+m.id,m.audio_duration_ms));
     }else if(Object.hasOwn(cardStates,m.kind)){
       b.append(cardView(m));
     }else if(m.kind==='file'){
       const href='/api/attachment/'+(selected.group?'group':'direct')+'/'+m.id;
       if(['image/jpeg','image/png','image/webp','image/gif'].includes(m.attachment_mime)){
         const img=el('img','attachmentPhoto');img.alt=m.attachment_name||'Shared image';img.onerror=()=>img.remove();img.tabIndex=0;img.onclick=()=>{const d=sheet(img.alt,'wide');d.append(img.cloneNode())};img.onkeydown=e=>{if(e.key==='Enter')img.click()};mediaPreview(img,href+'?preview=1',b);
       }
       const a=el('a','attachmentLink');a.href=href;a.download=m.attachment_name||'attachment';a.append(iconNode('attach'),document.createTextNode(m.attachment_name||'Download file'));b.append(a,el('span','attachmentSize',sizeText(m.attachment_size)+' · Download'));browserDownload(a);
     }else richText(b,m.body);
     messageTools(b,m);
     row.append(b);return row;
   });
 }
 // Keep existing audio elements in place so an incoming message does not interrupt playback.
 desired.forEach((n,i)=>{if(box.children[i]!==n)box.insertBefore(n,box.children[i]||null)});
 while(box.children.length>desired.length)box.lastElementChild.remove();
 if(keep)box.scrollTop=prevTop+box.scrollHeight-prevH;else if(scroll||nearBottom)box.scrollTop=box.scrollHeight;else box.scrollTop=prevTop;
}
function updateComposer(){
 const disabled=unavailable||blocked,active=!!voiceSession;
 if(disabled&&voiceSession)clearVoice();
 show('composeNotice',disabled);text('composeNotice',blocked?'You blocked this user. Unblock them to send a message.':selected?.group?'Viewers can read this project. Ask an administrator for editing access.':'Messaging is unavailable for this conversation.');
 show('composer',!disabled&&!active);show('composerFoot',!disabled&&!active);show('voicePanel',!disabled&&active);
 $('sendBtn').disabled=sendBusy||!$('messageInput').value.trim()||disabled||active;
 $('micBtn').disabled=sendBusy||disabled;show('micBtn',!$('messageInput').value.trim()&&!editing);show('sendBtn',!!$('messageInput').value.trim()||!!editing);$('attachBtn').disabled=sendBusy||disabled||fileSending;$('codeBtn').disabled=sendBusy||disabled;show('draftMode',!disabled&&!active&&codeMode);
}
function saveDraft(){if(selected&&!editing){const body=$('messageInput').value;body.trim()?drafts.set(selected.handle,{body,codeMode,reply:replyContext}):drafts.delete(selected.handle);persistDrafts()}}
function setCodeMode(mode){codeMode=mode;$('composer').classList.toggle('codeMode',mode);$('codeBtn').setAttribute('aria-pressed',String(mode));$('messageInput').placeholder=mode?'Paste or write code…':'Write a message…';updateComposer()}
async function openThread(p,restore=false){
 if(voiceSession)return toast('Send or discard your voice note first.');
 saveDraft();rememberPosition();threadSeq++;historyExpanded=false;
 selected={...p};threadRows=[];cursor=0;receipts={};firstUnread=null;
 $('messages').replaceChildren();hasMore=false;blocked=false;unavailable=false;readLast=0;
 const draft=drafts.get(p.handle);pendingNew=0;$('messageInput').value=draft?.body||'';
 editing=null;setContext(draft?.reply||null);setCodeMode(!!draft?.codeMode);
 delete prefs(p.handle).unread;saveOptions();
 showPage('Chats');if(!restore)pushRoute({page:'Chats',peer:p.handle});
 show('empty',false);show('thread',true);$('app').classList.add('inThread');
 resizeComposer();renderPeer();renderChats();$('messages').append(el('div','skeleton'));
 await refreshThread(true);restoreAudio().catch(()=>{});
 if(positions.has(p.handle)&&selected?.handle===p.handle)$('messages').scrollTop=positions.get(p.handle);
 if(window.innerWidth>660&&selected?.handle===p.handle)$('messageInput').focus();
}
async function refreshThread(scroll=false){
 if(!selected||!navigator.onLine)return;
 if(loadingThread){refreshAgain=true;return}
 const key=selected.handle,seq=threadSeq,after=threadRows.at(-1)?.id;
 loadingThread=true;
 try{
   const v=await api('thread?peer='+encodeURIComponent(key)+(after?'&after='+after+'&since='+cursor+'&first='+threadRows[0].id:''));
   if(seq!==threadSeq)return;
   if(v.reset){threadRows=[];refreshAgain=true;return}
   selected=v.peer;blocked=v.blocked;unavailable=v.unavailable;cursor=v.cursor;
   const changed=scroll||v.messages.length||receipts.seen!==v.seen||receipts.delivered!==v.delivered||!after;
   receipts={seen:v.seen,delivered:v.delivered};
   if(!after){hasMore=v.more;firstUnread=v.messages.find(m=>!m.outgoing&&m.id>v.read)?.id}
   else if(v.more)refreshAgain=true;
   const current=new Map(threadRows.map(m=>[m.id,m]));v.messages.forEach(m=>current.set(m.id,m));
   threadRows=[...current.values()].sort((a,b)=>a.id-b.id);
   renderPeer();updateComposer();
   if(v.activity?.length)text('peerStatus',v.activity.map(a=>'@'+a.handle+' '+a.mode+'…').join(' · '));
   if(changed){if(after&&!scroll)pendingNew+=v.messages.filter(m=>m.id>after&&!m.outgoing).length;cacheVault(true);renderMessages({scroll});checkBottom()}
   markVisible();
 }catch(e){
   if(seq!==threadSeq)return;
   if(e.status===404){clearVoice();for(const d of panels)d.close();resetThread();navigate('Chats',true)}
   if(scroll||e.status===404)toast(e.message);
 }finally{loadingThread=false;if((seq!==threadSeq||refreshAgain)&&selected){refreshAgain=false;refreshThread(seq!==threadSeq)}}
}
async function older(){if(!selected||!threadRows.length)return;const key=selected.handle,seq=threadSeq;try{const v=await api('thread?peer='+encodeURIComponent(key)+'&before='+threadRows[0].id);if(seq!==threadSeq)return;threadRows=[...v.messages,...threadRows];historyExpanded=true;hasMore=v.more;renderMessages({keep:true})}catch(e){toast(e.message)}}
async function send(){if(!selected||sendBusy||unavailable||blocked||voiceSession)return;const body=$('messageInput').value.trim();if(!body)return;if(editing)return editMessage(body);const ref=referenceData();const epoch=authEpoch,key=selected.handle,kind=codeMode?'code':'text',prior=retryIds.get(key),clientId=prior?.body===body&&prior?.kind===kind?prior.clientId:crypto.randomUUID();retryIds.set(key,{body,kind,clientId});sendBusy=true;text('sendingStatus','Sending…');show('sendingStatus',true);updateComposer();try{await api('send',{peer:key,body,kind,client_id:clientId,...ref});if(epoch!==authEpoch)return;retryIds.delete(key);if(drafts.get(key)?.body?.trim()===body)drafts.delete(key);persistDrafts();if(selected?.handle===key&&$('messageInput').value.trim()===body){$('messageInput').value='';setContext(null);setCodeMode(false);resizeComposer()}await refreshThread(true);await refreshChats()}catch(e){
 if(epoch===authEpoch&&(!e.status||e.status>=500||!navigator.onLine)&&offlineEnabled){try{await enqueueMessage({peer:key,body,kind,client_id:clientId,...ref});if(epoch===authEpoch&&selected?.handle===key&&$('messageInput').value.trim()===body){$('messageInput').value='';setContext(null);setCodeMode(false);resizeComposer();drafts.delete(key);persistDrafts()}retryIds.delete(key);toast('Queued. DevChat will send it when connected.')}catch{toast('Could not save offline. Your draft is still here.')}}else toast(navigator.onLine?e.message:'You are offline. Your draft is still here; retry when connected.');
 }finally{show('sendingStatus',false);sendBusy=false;updateComposer();$('messageInput').focus()}}
function resizeComposer(){const a=$('messageInput');a.style.height='auto';a.style.height=Math.min(a.scrollHeight,150)+'px';updateComposer()}
for(let i=0;i<38;i++){
 const line=document.createElementNS('http://www.w3.org/2000/svg','path');
 line.setAttribute('d',`M-10 ${60+i*7} C350 ${-180+i*14} 520 ${460-i*6} 850 ${215+i*4} S1300 ${20+i*9} 1450 ${100+i*5}`);
 $('ripples').append(line);
}
function authView(mode){
 authMode=mode;
 $('accountEmail').autocomplete=mode==='register'?'email':'username';
 $('recoveryInput').value='';
 $('displayName').setCustomValidity('');
 const reg=mode==='register',recover=mode==='recover',link=mode==='link',legacy=mode==='legacy',login=legacy||mode==='login';
 text('authTitle',reg?'Create your account':recover?'Reset your password':link?'Keep your existing profile':'Welcome to DevChat');
 for(const [label,id,active] of [['displayNameLabel','displayName',reg],['legacyLabel','handle',legacy||recover],['emailLabel','accountEmail',!legacy&&!recover],['recoveryLabel','recoveryInput',recover]]){
   show(label,active);$(id).disabled=!active;$(id).required=active;
 }
 if(link)$('accountEmail').value=legacyProfile?.email||'';
 text('identifierLabel',recover?'Email address or username':'Previous username');
 text('passwordLabel',recover?'New password':'Password');
 $('accountPassword').autocomplete=login?'current-password':'new-password';
 $('accountPassword').placeholder=login?'Enter your password':'At least 6 characters';
 $('accountPassword').value='';resetPasswordAssist('auth');
 text('submitAuth',reg?'Create Account':recover?'Reset password':link?'Set password':'Sign In');
 show('emailRecoveryOpen',login);show('registerTab',mode==='login');show('loginTab',mode!=='login');
 text('joinPrompt',reg?'Already have an account? ':legacy?'Use email instead? ':login?'New to DevChat? ':'Back to ');
 show('signIn',legacyMigration&&recover);show('legacyLogin',false);text('authError','');
}
function showAuth(){for(const xhr of ongoingMedia)xhr.abort();resetAlerts();if(me)window.devchatAndroid?.logout();resetWorkspace();endLocalCall();clearFeatureView();if(voiceSession)clearVoice();authEpoch++;threadSeq++;me=null;selected=null;drafts.clear();retryIds.clear();fileDraft=null;codeMode=false;chats=[];threadRows=[];readLast=0;chatListSignature='';$('chatList').replaceChildren();$('messages').replaceChildren();$('messageInput').value='';$('editEmail').value='';$('app').classList.remove('inThread');show('thread',false);show('empty',true);for(const id of ['settingsDialog','findDialog','peerDialog','profileViewDialog','recoveryDialog','groupDialog','groupInfoDialog','fileDialog','installDialog','verifyDialog','reportDialog','adminDialog','queueDialog','emailRecoveryDialog','vaultDialog'])if($(id).open)$(id).close();show('loading',false);show('app',false);$('profileForm').reset();show('auth',true);authView('login')}
function enterApp(p,configured=false){authEpoch++;resetRetry();resetAlerts();me=p;startWorkspace();window.devchatAndroid?.session();$('filter').value='';setChatFilter('all');presenceReachable=navigator.onLine;presenceLastAttempt=0;chatListSignature='';show('loading',false);show('auth',false);show('app',true);text('connection',navigator.onLine?'Connecting…':'Offline');text('myHandle',me.handle);text('shareHandle','@'+(me.details?.username||me.handle));avatar($('myAvatar'),me);renderChats();refreshChats();loadFeatures(configured);heartbeat(true)}
function recovery(code){if(!code)return;text('recoveryCode',code.match(/.{1,4}/g).join('-'));$('recoveryDialog').showModal()}
$('recoveryDialog').addEventListener('close',()=>text('recoveryCode',''));
$('recoveryDialog').addEventListener('cancel',e=>e.preventDefault());
$('copyRecovery').onclick=async()=>{try{await navigator.clipboard.writeText($('recoveryCode').textContent);toast('Recovery code copied. Store it privately.')}catch{toast('Please select and copy your recovery code manually.')}};
// Timeouts apply only to startup reads. Never replay or cancel a message or login.
let startupId=0;
async function startupRead(path,timeout){
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),timeout);
 try{return await api(path,undefined,controller.signal)}
 catch(e){
   if(controller.signal.aborted)throw Error('Connection timed out. Check your network and try again.');
   throw e;
 }finally{clearTimeout(timer)}
}
async function init(){
 const id=++startupId,epoch=authEpoch;
 if(androidBuild&&!navigator.onLine){showAuth();text('authError','You are offline. Reconnect or open saved history.');return}
 const [config,session]=await Promise.allSettled([startupRead('config',4000),startupRead('me',10000)]);
 if(epoch!==authEpoch||id!==startupId)return;
 const configured=config.status==='fulfilled';
 if(configured){legacyMigration=config.value.legacyMigration;configureFeatures(config.value)}
 if(session.status==='fulfilled'){
   const v=session.value;
   if(v.profile){enterApp(v.profile,configured);return}
   if(v.legacy){legacyProfile=v.legacy;showAuth();authView('link');return}
   showAuth();
 }else{
   showAuth();
   const e=session.reason;
   if(e.status!==401)text('authError',navigator.onLine?e.message:'You are offline. Sign in when connected, or unlock your local offline history.');
 }
}
$('loginTab').onclick=()=>authView('login');
$('registerTab').onclick=()=>authView('register');
$('legacyLogin').onclick=$('previousLogin').onclick=()=>{$('emailRecoveryDialog').close();authView('legacy')};
$('recoverTab').onclick=()=>{$('handle').value=$('resetEmail').value||$('accountEmail').value||$('handle').value;$('emailRecoveryDialog').close();authView('recover')};
function resetPasswordAssist(which,toggle=false){
 const field=$(which==='email'?'emailNewPassword':'accountPassword');
 const visible=toggle&&field.type==='password';
 field.type=visible?'text':'password';
 $(which==='email'?'toggleEmailPassword':'togglePassword').setAttribute('aria-label',visible?'Hide password':'Show password');
}
$('togglePassword').onclick=()=>resetPasswordAssist('auth',true);
$('toggleEmailPassword').onclick=()=>resetPasswordAssist('email',true);
$('displayName').oninput=()=> $('displayName').setCustomValidity('');
$('profileForm').addEventListener('submit',async e=>{
 e.preventDefault();text('authError','');const btn=$('submitAuth'),mode=authMode;
 if(mode==='register'&&!$('displayName').value.trim()){
   $('displayName').setCustomValidity('Enter your name.');$('displayName').reportValidity();return;
 }
 btn.disabled=true;btn.setAttribute('aria-busy','true');
 for(const id of ['registerTab','loginTab','emailRecoveryOpen','legacyLogin'])$(id).disabled=true;
 try{
   const path=mode==='register'?'register':mode==='recover'?'recover':mode==='link'?'link':'login';
   const b={password:$('accountPassword').value};
   if(mode==='recover'&&$('handle').value.includes('@'))b.email=$('handle').value;
   else if(mode==='legacy'||mode==='recover')b.handle=$('handle').value;
   else b.email=$('accountEmail').value;
   if(mode==='register')b.name=$('displayName').value;
   if(mode==='recover')b.recoveryCode=$('recoveryInput').value;
   const v=await api(path,b);$('accountPassword').value='';resetPasswordAssist('auth');$('recoveryInput').value='';enterApp(v.profile);recovery(v.recoveryCode);
 }catch(e){text('authError',e.message);show('legacyLogin',mode==='login'&&e.status===409)}finally{
   btn.disabled=false;btn.removeAttribute('aria-busy');
   for(const id of ['registerTab','loginTab','emailRecoveryOpen','legacyLogin'])$(id).disabled=false;
 }
});
function find(){if(voiceSession){toast('Send or discard your voice note before starting another chat.');return}text('shareHandle','@'+(me.details?.username||me.handle));$('findResult').replaceChildren(el('span','','Enter a username to find a person.'));$('findHandle').value='';$('findDialog').showModal();$('findHandle').focus()}
for(const id of ['newChat','emptyFind','findFooter'])$(id).onclick=()=>navigate('Discover');
$('emptyNotes').onclick=()=>openThread(me);
$('filter').oninput=renderChats;
document.querySelectorAll('[data-chat-filter]').forEach(b=>b.onclick=()=>setChatFilter(b.dataset.chatFilter));
$('overviewUnread').onclick=()=>setChatFilter('unread',true);
$('overviewGroups').onclick=()=>setChatFilter('groups',true);
$('overviewOnline').onclick=()=>setChatFilter('online',true);

$('findForm').onsubmit=async e=>{e.preventDefault();const box=$('findResult');box.replaceChildren(el('span','','Searching…'));try{const v=await api('search?q='+encodeURIComponent($('findHandle').value.trim().replace(/^@/,'')));box.replaceChildren();if(!v.results.length)box.append(el('span','','No user found. Check the exact username and try again.'));else v.results.forEach(p=>box.append(getChatRow(p,true)))}catch(e){box.replaceChildren(el('span','error',e.message))}};
$('composer').onsubmit=e=>{e.preventDefault();send()};
$('messageInput').oninput=()=>{resizeComposer();saveDraft();activity('typing')};$('codeBtn').onclick=()=>{setCodeMode(!codeMode);saveDraft();$('messageInput').focus()};$('cancelCode').onclick=()=>{setCodeMode(false);saveDraft()};
$('messageInput').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!codeMode&&options.enter!==false){e.preventDefault();send()}};
async function copy(value,message){try{await navigator.clipboard.writeText(value);toast(message)}catch{toast('Could not copy automatically. Please select and copy the text.')}}
$('shareCopy').onclick=()=>copy('@'+(me.details?.username||me.handle),'Username copied.');
$('copyLink').onclick=()=>copy(location.origin+'/', 'DevChat link copied.');
function settings(){if(voiceSession){toast('Send or discard your voice note first.');return}editProfileFields();text('settingsError','');$('editName').value=me.name;$('editAbout').value=me.about||'';$('editRole').value=me.developer_role||'';$('editSkills').value=me.skills||'';$('editPresence').checked=!!me.share_presence;$('editHandle').value='@'+(me.details?.username||me.handle);$('editEmail').value=me.email||'';$('editCurrentPassword').value='';show('editCurrentPasswordLabel',false);avatar($('settingsAvatar'),me);show('removeAvatar',!!me.avatar_version);refreshFeatureSettings();$('settingsDialog').showModal()}
$('myAvatar').onclick=()=>navigate('Profile');
$('editEmail').oninput=()=>show('editCurrentPasswordLabel',$('editEmail').value.trim().toLowerCase()!==me.email);
$('settingsForm').onsubmit=async e=>{e.preventDefault();try{const v=await api('profile',{name:$('editName').value,handle:me.handle,email:$('editEmail').value,current_password:$('editCurrentPassword').value,about:$('editAbout').value,developer_role:$('editRole').value,skills:$('editSkills').value,share_presence:$('editPresence').checked,...profileEdits()});$('editCurrentPassword').value='';dirtyProfile=false;me=v.profile;if(page==='Profile')profilePage();avatar($('myAvatar'),me);if(selected?.handle===me.handle){selected=me;renderPeer()}$('settingsDialog').close();toast('Profile updated.');refreshChats()}catch(e){text('settingsError',e.message)}};
function updateOwnProfile(p){me=p;avatar($('myAvatar'),me);avatar($('settingsAvatar'),me);show('removeAvatar',!!me.avatar_version);chatListSignature='';if(selected?.handle===me.handle){selected={...me};renderPeer()}refreshChats()}
async function imageBlob(file,fit=false){
 if(!file||!file.type.startsWith('image/')||file.size>15*1024*1024)throw Error('Choose an image under 15 MB.');
 const url=URL.createObjectURL(file);try{
   const img=new Image();img.src=url;await img.decode();
   if(!img.width||!img.height)throw Error('Cannot read this image.');
   const canvas=document.createElement('canvas');canvas.width=canvas.height=512;const side=Math.min(img.width,img.height),ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,512,512);if(fit){const scale=Math.min(1,960/Math.max(img.width,img.height));canvas.width=img.width*scale;canvas.height=img.height*scale;ctx.drawImage(img,0,0,canvas.width,canvas.height)}else ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,512,512);
   for(const q of (dataSaver()?[.67,.55,.4]:[.86,.72,.56,.42])){const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',q));if(blob&&blob.size<=524288)return blob}throw Error('Try a smaller photo.');
 }finally{URL.revokeObjectURL(url)}
}
$('changePhoto').onclick=()=>$('avatarInput').click();
$('avatarInput').onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return;text('settingsError','Uploading photo…');e.target.disabled=true;
 try{const blob=await imageBlob(file);const r=await fetch('/api/avatar',{method:'POST',credentials:'same-origin',headers:{'content-type':'image/jpeg'},body:blob});const v=await r.json();if(!r.ok)throw Error(v.error||'Photo upload failed.');updateOwnProfile(v.profile);text('settingsError','');toast('Profile photo updated.')}catch(err){text('settingsError',err.message)}finally{e.target.disabled=false;e.target.value=''}
};
$('removeAvatar').onclick=async()=>{try{const v=await api('avatar?remove=1',{});updateOwnProfile(v.profile);toast('Photo removed.')}catch(e){text('settingsError',e.message)}};
$('signOut').onclick=async()=>{try{await beforeSignOut();await api('logout',{});$('settingsDialog').close();selected=null;chats=[];threadRows=[];$('app').classList.remove('inThread');show('thread',false);show('empty',true);showAuth();toast('Signed out.')}catch(e){text('settingsError',e.message)}};
function standalone(){return androidBuild||window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true}
function installButtons(){show('installSettings',!standalone())}
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;installButtons()});
window.addEventListener('appinstalled',()=>{installPrompt=null;show('installSettings',false);if($('installDialog').open)$('installDialog').close();toast('DevChat installed.')});
function installHelp(){
 const guide=$('installGuide'),ios=/iPhone|iPad|iPod/i.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1,android=/Android/i.test(navigator.userAgent);
 const steps=ios?['Open this link in Safari.','Tap Share, then Add to Home Screen.','Tap Add and launch DevChat from your Home Screen.']:android?['Open this link in Chrome.','Tap the three-dot menu and select Install app or Add to Home screen.','Confirm the installation and open the DevChat icon.']:['Open this link in Chrome or Microsoft Edge.','Use the browser’s Install app option in the address bar or menu.','If the option is unavailable (for example in desktop Firefox), use Chrome or Edge.'];
 const list=el('ol','installSteps');steps.forEach(v=>list.append(el('li','',v)));guide.replaceChildren(list);
 $('openBrowser').href=location.origin+'/';$('installDialog').showModal();
}
async function installApp(){
 if(standalone()){toast('DevChat is already installed.');return}
 if(installPrompt){const event=installPrompt;installPrompt=null;try{await event.prompt();const choice=await event.userChoice;if(choice.outcome==='accepted'){if($('installDialog').open)$('installDialog').close();return}}catch{}}
 if(!$('installDialog').open)installHelp();
}
$('installSettings').onclick=installApp;
$('copyInstallLink').onclick=()=>copy(location.origin+'/','DevChat install link copied.');
installButtons();
if(!androidBuild&&'serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).catch(()=>{});
$('cancelProject').onclick=()=>$('groupDialog').close();
function groupDialog(){if(voiceSession){toast('Send or discard your voice note first.');return}text('groupError','');$('groupName').value='';setupProject();$('groupDialog').showModal()}
$('emptyGroup').onclick=groupDialog;
$('groupForm').onsubmit=async e=>{
 e.preventDefault();const btn=$('createGroupBtn');btn.disabled=true;text('groupError','');
 try{const v=await api('groups',{name:$('groupName').value,members:[...chosen],details:{...values($('projectFields')),description:$('projectDescription').value},listed:$('projectListed').checked,viewer:$('groupViewer').checked});const photo=$('groupPhoto').files[0];if(photo)try{await uploadPortrait(v.peer.handle,photo)}catch(e){toast('Project created. '+e.message)}$('groupDialog').close();await refreshChats();openThread(v.peer)}catch(e){text('groupError',e.message)}finally{btn.disabled=false}
};
function groupDetails(){
 text('groupInfoName',selected.name);text('groupMemberCount',(selected.member_count||0)+' members');const list=$('groupMemberList');list.replaceChildren();
 for(const p of selected.members||[]){const row=el('div','memberRow'),av=el('div','avatar'),info=el('div');avatar(av,p);info.append(el('strong','',p.name),el('span','','@'+p.handle));row.append(av,info);list.append(row)}
 teamControls(list);$('groupInfoDialog').showModal();
}
$('leaveGroup').onclick=async()=>{
 if(!selected?.group)return;
 if(!confirm('Leave this group? You will no longer be able to access its messages.'))return;
 const key=selected.handle;try{await api('groups/leave',{peer:key});$('groupInfoDialog').close();$('navChats').click();chats=chats.filter(c=>c.handle!==key);drafts.delete(key);renderChats();await refreshChats();toast('You left the group.')}catch(e){toast(e.message)}
};
function sizeText(n){return n<1024?Math.round(n)+' B':n<1024*1024?(n/1024).toFixed(1)+' KB':(n/(1024*1024)).toFixed(1)+' MB'}
$('attachBtn').onclick=()=>{if(selected&&!fileSending)$('fileInput').click()};
$('fileInput').onchange=e=>{
 const file=e.target.files?.[0];e.target.value='';if(!file||!selected)return;
 prepareFile(file);
};
function previewFile(file){
 if(!file.size||file.size>MAX_FILE_BYTES){toast('Choose a non-empty file up to '+sizeText(MAX_FILE_BYTES)+'.');return}
 fileDraft={file,peer:selected.handle,clientId:crypto.randomUUID(),epoch:authEpoch};
 text('fileTarget','To: '+display(selected));text('fileName',file.name);text('sendFile','Send file');text('fileSize',sizeText(file.size));text('fileError','');$('fileDialog').showModal();
};
$('fileDialog').addEventListener('cancel',e=>{if(fileSending)e.preventDefault()});
$('fileDialog').addEventListener('close',()=>{if(!fileSending)fileDraft=null});
$('sendFile').onclick=async()=>{
 const draft=fileDraft;if(!draft||fileSending)return;
 fileSending=true;$('fileDialog').querySelector('.dialogHead button').disabled=true;$('sendFile').disabled=true;text('sendFile','Uploading…');text('fileError','');
 try{
   const q=new URLSearchParams({peer:draft.peer,client_id:draft.clientId,name:draft.file.name});
   await transfer('/api/send-file?'+q,draft.file,n=>text('sendFile','Uploading · '+n));
   if(authEpoch===draft.epoch){fileDraft=null;if($('fileDialog').open)$('fileDialog').close();await refreshThread(true);await refreshChats();toast('File sent.')}
 }catch(e){if(authEpoch===draft.epoch)text('fileError',e.message||'Unable to upload. Try again.')}finally{fileSending=false;$('fileDialog').querySelector('.dialogHead button').disabled=false;$('sendFile').disabled=false;text('sendFile',fileDraft?'Retry upload':'Send file');updateComposer()}
};
function fillPeerProfile(p){
 avatar($('profileViewAvatar'),p);text('profileViewName',p.name);text('profileViewHandle','@'+p.handle);
 text('profileViewPresence',presenceLabel(p));$('profileViewPresence').classList.toggle('online',presenceOnline(p));
 text('profileViewAbout',p.about||'No about information yet.');
 const d=p.details||{};
 text('profileViewRole',[p.developer_role,d.organization,d.availability].filter(Boolean).join(' · '));show('profileViewRoleSection',!!$('profileViewRole').textContent);
 const more=$('profileExtra');more.replaceChildren();
 if(d.interests)more.append(el('p','small',d.interests));
 if(d.github)more.append(link('GitHub ↗',d.github));
 if(d.portfolio)more.append(link('Portfolio ↗',d.portfolio));
 const skills=$('profileViewSkills');skills.replaceChildren();for(const skill of [p.skills,d.languages].filter(Boolean).join(',').split(',').map(x=>x.trim()).filter(Boolean))skills.append(el('span','skillChip',skill));
 show('profileViewSkillsSection',!!skills.children.length);
}
$('viewPeerProfile').onclick=async()=>{
 if(!selected||!me)return;
 if(voiceSession){toast('Send or discard your voice note first.');return}
 if(selected.group){groupDetails();return}
 if(selected.handle===me.handle){settings();return}
 const p=selected,epoch=authEpoch;
 fillPeerProfile(p);text('profileViewStatus','');$('profileViewDialog').showModal();
 try{const v=await api('profile/view?handle='+encodeURIComponent(p.handle));if(epoch===authEpoch&&$('profileViewDialog').open&&selected?.handle===p.handle)fillPeerProfile(v.profile)}
 catch(e){if(epoch===authEpoch&&$('profileViewDialog').open)text('profileViewStatus',e.message)}
};
$('profileViewClose').onclick=()=>$('profileViewDialog').close();
$('peerOptions').onclick=()=>{if(!selected)return;if(voiceSession){toast('Send or discard your voice note first.');return}if(selected.group){groupDetails();return}text('optionsHandle','@'+selected.handle);text('blockBtn',blocked?'Unblock user':'Block user');$('peerDialog').showModal()};
$('blockBtn').onclick=async()=>{if(!selected)return;try{await api('block',{peer:selected.handle,block:!blocked});$('peerDialog').close();refreshThread(true);toast(blocked?'User unblocked.':'User blocked.')}catch(e){toast(e.message)}};
function renderVoice(){
 const s=voiceSession;
 updateComposer();if(!s||voiceSession!==s)return;
 const review=s.phase==='review'||s.phase==='sending';
 show('voiceRecording',!review);show('voiceReview',review);
 $('voicePanel').classList.toggle('requesting',s.phase==='requesting'||s.phase==='stopping');
 text('recordLabel',s.phase==='requesting'?'Waiting for microphone access':s.phase==='stopping'?'Preparing recording':'Recording voice note');
 text('recordHint',s.phase==='requesting'?'Allow microphone access in your browser':'Maximum '+durationText(MAX_RECORD_MS)+' · '+sizeText(MAX_RECORD_BYTES));
 text('recordTimer',durationText(s.elapsed||0,true));
 $('pauseVoice').disabled=s.phase!=='recording';$('stopVoice').disabled=s.phase!=='recording';$('discardVoice').disabled=s.phase==='sending';
 $('sendVoice').disabled=s.phase==='sending';text('voiceLength',durationText(s.elapsed||0)+' · Listen before sending');
 text('voiceStatus',s.phase==='sending'?'Uploading voice note…':s.status||'');
}
function stopStream(s){s.meter?.close().catch(()=>{});if(s.timer)clearInterval(s.timer);s.timer=null;for(const t of s.stream?.getTracks()||[])t.stop()}
function clearVoice(){currentPlayer?.();$('previewPlayer').replaceChildren();
 const s=voiceSession;if(!s)return;voiceSession=null;
 if(s.recorder&&s.recorder.state!=='inactive')try{s.recorder.stop()}catch{}
 stopStream(s);const preview=$('voicePreview');preview.pause();preview.removeAttribute('src');preview.load();if(s.url)URL.revokeObjectURL(s.url);show('voicePanel',false);
}
function discardVoice(){if(!voiceSession||voiceSession.phase==='sending')return;if(offlineEnabled)removeAudioDraft(me.account_id);clearVoice();updateComposer();toast('Voice note discarded.')}
function finishRecording(s){
 stopStream(s);
 if(voiceSession!==s)return;
 s.elapsed=Math.min(MAX_RECORD_MS,Math.max(0,s.elapsed||Math.round(performance.now()-s.started)));
 const type=s.recorder.mimeType||s.chunks[0]?.type||s.type;
 const blob=new Blob(s.chunks,{type});
 if(!blob.size||s.elapsed<200||blob.size>MAX_RECORD_BYTES||!type){clearVoice();updateComposer();toast(blob.size>MAX_RECORD_BYTES?'Recording is too large. Try a shorter note.':'No usable recording. Please try again.');return}
 s.blob=blob;s.phase='review';s.url=URL.createObjectURL(blob);s.chunks=[];
 s.status='';previewAudio(s);renderVoice();
}
function stopRecording(){
 const s=voiceSession;if(!s||s.phase!=='recording')return;
 if(!s.paused)s.elapsed=Math.min(MAX_RECORD_MS,Math.round(performance.now()-s.started));s.phase='stopping';clearInterval(s.timer);s.timer=null;
 try{s.recorder.stop()}catch{clearVoice();updateComposer();toast('Unable to finish the recording.')}
 renderVoice();
}
async function recordVoice(){
 currentPlayer?.();
 if(!selected||callSession||voiceSession||sendBusy||unavailable||blocked)return;
 if(!navigator.mediaDevices?.getUserMedia||typeof MediaRecorder==='undefined'){toast('Recording is not supported in this browser. Try DevChat in Chrome, Firefox or Safari over HTTPS.');return}
 const s={phase:'requesting',peer:selected.handle,chunks:[],bytes:0,elapsed:0,status:'',clientId:crypto.randomUUID()};voiceSession=s;renderVoice();
 try{
   const stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true},video:false});
   s.stream=stream;if(voiceSession!==s){stopStream(s);return}
   const preferred=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus','audio/webm','audio/ogg'].find(t=>MediaRecorder.isTypeSupported(t));
   const options={audioBitsPerSecond:features.partBytes?(dataSaver()?16000:32000):features.mediaMode==='r2'?48000:MAX_RECORD_MS>120000?12000:dataSaver()?16000:24000};if(preferred)options.mimeType=preferred;
   let rec;try{rec=new MediaRecorder(stream,options)}catch{rec=new MediaRecorder(stream,preferred?{mimeType:preferred}:undefined)}
   s.recorder=rec;s.type=preferred||rec.mimeType;
   rec.ondataavailable=e=>{if(voiceSession===s&&e.data.size){s.chunks.push(e.data);s.bytes+=e.data.size;if(s.bytes>MAX_RECORD_BYTES-16384&&s.phase==='recording')stopRecording()}};
   rec.onstop=()=>finishRecording(s);
   rec.onerror=()=>{if(voiceSession===s){clearVoice();updateComposer();toast('Recording failed. Please try again.')}};
   rec.start(1000);s.started=performance.now();s.phase='recording';meter(s);activity('recording');
   s.timer=setInterval(()=>{if(voiceSession!==s||s.paused)return;activity('recording');s.elapsed=Math.min(MAX_RECORD_MS,Math.round(performance.now()-s.started));text('recordTimer',durationText(s.elapsed,true));if(s.elapsed>=MAX_RECORD_MS)stopRecording()},200);
   for(const track of stream.getAudioTracks())track.addEventListener('ended',()=>{if(voiceSession===s&&s.phase==='recording')stopRecording()});
   renderVoice();
 }catch(e){stopStream(s);if(voiceSession!==s)return;clearVoice();updateComposer();toast(e.name==='NotAllowedError'?'Microphone access was not granted. Allow it in your browser and try again.':e.name==='NotFoundError'?'No microphone found. Connect a microphone and try again.':'Could not start a recording. Check your microphone and browser.')}
}
async function sendVoice(){
 const s=voiceSession;if(!s||s.phase!=='review'||selected?.handle!==s.peer)return;
 $('voicePreview').pause();s.phase='sending';s.status='';renderVoice();
 try{
   const q=new URLSearchParams({peer:s.peer,client_id:s.clientId,duration_ms:String(s.elapsed),...referenceData()});
   await transfer('/api/send-voice?'+q,s.blob,n=>text('voiceStatus','Uploading · '+n));
   if(voiceSession===s){if(offlineEnabled)removeAudioDraft(me.account_id);setContext(null);clearVoice();updateComposer();await refreshThread(true);await refreshChats();toast('Voice note sent.')}
 }catch(e){if(voiceSession===s){s.phase='review';s.status=e.message;renderVoice();toast(e.message)}}
}
$('micBtn').onclick=recordVoice;
$('stopVoice').onclick=stopRecording;
$('discardVoice').onclick=discardVoice;
$('sendVoice').onclick=sendVoice;
$('voicePreview').addEventListener('play',()=>{for(const a of document.querySelectorAll('audio'))if(a!==$('voicePreview'))a.pause()});
window.addEventListener('pagehide',()=>{if(voiceSession)clearVoice()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&voiceSession?.phase==='recording')stopRecording()});
let lastInteraction=Date.now(),lastPoll=0;
for(const type of ['pointerdown','keydown','visibilitychange'])document.addEventListener(type,()=>{lastInteraction=Date.now()});
setInterval(()=>{
 if(!me||!navigator.onLine||document.hidden)return;
 const now=Date.now();
 if(now<retryAfter)return;
 if(page==='Updates')feedRefresh?.();
 const delay=now-lastInteraction>120000?30000:dataSaver()?(selected?10000:20000):selected?(androidBuild?2500:5000):10000;
 if(now-lastPoll>=delay){lastPoll=now;refreshChats();refreshThread()}
 heartbeat();
},2500);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible'&&me){refreshChats();refreshThread();heartbeat(true)}});
window.addEventListener('offline',()=>{if(me)connection(false);toast('Offline. You can keep writing in your current chat.')});
window.addEventListener('online',()=>{resetRetry();if(me){refreshChats();refreshThread(true);flushQueue();heartbeat(true)}else if(!$('accountPassword').value&&!$('accountEmail').value&&!$('handle').value)init();toast('Connection restored.')});

