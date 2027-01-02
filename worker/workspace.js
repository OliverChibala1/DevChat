// Account-scoped navigation, device preferences and local drafts.
let pendingNew=0,page='Chats',options={},cursor=0,receipts={},refreshAgain=false,firstUnread=null,editing=null,replyContext=null,dirtyProfile=false;
let lastActivity=0,writing=Promise.resolve(),panelId=0,selectedTab='Overview';
const positions=new Map(),chosen=new Set(),acks=new Map(),panels=[],multi=new Set();
function btn(label,handler,cls='secondary'){
 const b=el('button',cls,label);b.type='button';
 b.onclick=async e=>{if(b.disabled)return;try{b.disabled=true;await handler(e)}catch(err){feedback(err.message)}finally{b.disabled=false}};
 return b;
}
function feedback(message){
 const d=document.querySelector('dialog[open]:last-of-type')||[...document.querySelectorAll('dialog[open]')].at(-1);
 if(!d)return toast(message);
 let p=d.querySelector('.feedback');if(!p){p=el('p','feedback');p.role='status';d.append(p)}p.textContent=message;p.scrollIntoView({block:'nearest'});
}
const actions=(...nodes)=>{const bar=el('div','actions');bar.append(...nodes);return bar};
function field(box,label,key,kind='',value='',max=160){
 const l=el('label','',label),n=el(Array.isArray(kind)?'select':kind==='area'?'textarea':'input');n.name=key;
 if(Array.isArray(kind))for(const x of kind)n.add(new Option(x,x));
 else if(kind==='area')n.rows=3;else n.type=kind||'text';
 if(kind==='checkbox'){n.checked=!!value;l.className='presencePreference'}else if(value!==''||!Array.isArray(kind))n.value=value;
 n.maxLength=max;l.append(n);box.append(l);return n;
}
function values(box){return Object.fromEntries([...box.querySelectorAll('[name]')].map(n=>[n.name,n.type==='checkbox'?n.checked:n.value]))}
function fieldsUI(box,spec,data={}){
 box.replaceChildren();
 for(const [k,len] of Object.entries(spec))field(box,({github:'GitHub URL',portfolio:'Portfolio URL',repository:'Repository URL',interests:'Collaboration interests',languages:'Programming languages'})[k]||k[0].toUpperCase()+k.slice(1),k,k==='availability'?['',...availability]:len>300?'area':'',data[k],len);
}
function link(label,url){const a=el('a','textBtn',label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a}
// Closing a dialog traverses history asynchronously. Queue a replacement
// (e.g. attachment sheet → file preview) until its popstate has arrived.
let closingPanel=false,deferredRoute=null;
function pushRoute(route){
 if(closingPanel){deferredRoute=route;return}
 const replace=history.state?.panel&&!panels.some(d=>d.open&&d.dataset.panel===history.state.panel);
 history[replace?'replaceState':'pushState'](route,'',location.pathname);
}
function watchDialog(d){
 d.addEventListener('beforetoggle',e=>{
   if(e.newState!=='open'||!me||d.id==='recoveryDialog')return;
   d.dataset.panel=String(++panelId);panels.push(d);pushRoute({page,peer:selected?.handle,panel:d.dataset.panel});
 });
 d.addEventListener('cancel',e=>{if(!canClose(d))e.preventDefault()});
 d.addEventListener('close',()=>{
   if(d.open)return;
   const i=panels.lastIndexOf(d);if(i>=0)panels.splice(i,1);
   if(d.dataset.panel&&history.state?.panel===d.dataset.panel){
     closingPanel=true;history.back();
   }
   if(d.classList.contains('sheet'))d.remove();
 });
}
function canClose(d){
 if(d===$('fileDialog')&&fileSending)return false;
 if(d===$('settingsDialog')&&dirtyProfile&&!confirm('Discard profile changes?'))return false;
 return true;
}
function sheet(title,cls=''){
 const d=el('dialog','sheet '+cls),h=el('header','dialogHead');
 const close=btn('×',()=>d.close(),'iconBtn');close.ariaLabel='Close';h.append(el('h2','',title),close);d.append(h);
 document.body.append(d);watchDialog(d);d.showModal();return d;
}
function menu(title,entries){
 const d=sheet(title,'menu');
 for(const [label,fn] of entries)if(fn)d.append(btn(label,()=>{d.close();return fn()},'menuItem'));
 return d;
}
function rememberPosition(){
 const box=$('messages');if(selected){if(box.scrollHeight-box.clientHeight-box.scrollTop>90)positions.set(selected.handle,box.scrollTop);else positions.delete(selected.handle)}
}
function resetThread(){
 if(selected){rememberPosition();saveDraft()}
 threadSeq++;selected=null;threadRows=[];editing=null;replyContext=null;multi.clear();
 $('app').classList.remove('inThread');$('messages').replaceChildren();show('thread',false);show('empty',true);show('jumpEnd',false);
}
function resetWorkspace(){
 currentPlayer?.();
 for(const d of document.querySelectorAll('dialog[open]'))d.close();
 panels.length=0;closingPanel=false;deferredRoute=null;positions.clear();acks.clear();multi.clear();options={};feedRefresh=null;dirtyProfile=false;page='Chats';
 $('workspace').replaceChildren();history.replaceState({page},'',location.href);
}
function showPage(name){
 if(name!=='Updates')feedRefresh=null;
 page=name;
 document.querySelectorAll('[data-page]').forEach(b=>{b.classList.toggle('active',b.dataset.page===name);if(b.dataset.page===name)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')});
 show('sidebar',name==='Chats');show('conversation',name==='Chats');show('workspace',name!=='Chats');
 $('app').classList.toggle('otherPage',name!=='Chats');
}
function navigate(name,restore=false){
 if(voiceSession)return toast('Send or discard your recording first.');
 if(!restore&&(page!==name||selected))pushRoute({page:name});
 resetThread();showPage(name);
 if(name==='Chats'){renderChats();return}
 $('workspace').scrollTop=0;
 ({Discover:discoverPage,Profile:profilePage,Projects:projectsPage,Updates:updatesPage})[name]();
}
window.addEventListener('popstate',e=>{
 if(closingPanel){
   closingPanel=false;
   const route=deferredRoute;deferredRoute=null;
   if(me&&route&&(!route.panel||panels.some(d=>d.open&&d.dataset.panel===route.panel)))pushRoute(route);
   return;
 }
 if(!me)return;
 const top=panels.filter(d=>d.open).at(-1);
 if(top){
   if(canClose(top))top.close();else history.pushState({page,peer:selected?.handle,panel:top.dataset.panel},'');
   return;
 }
 if(voiceSession&&e.state?.peer===selected?.handle)return;
 if(voiceSession){
   pushRoute({page,peer:selected?.handle});toast('Send or discard the recording first.');return;
 }
 const route=e.state||{};
 if(route.peer){if(selected?.handle!==route.peer){const p=chats.find(c=>c.handle===route.peer);if(p)openThread(p,true);else navigate('Chats',true)}}
 else navigate(route.page||'Chats',true);
});
document.querySelectorAll('dialog').forEach(watchDialog);
window.addEventListener('keydown',e=>{
 if(!me||document.querySelector('dialog[open]')||!selected||(!e.ctrlKey&&!e.metaKey))return;
 if(e.key.toLowerCase()==='f'){e.preventDefault();$('searchThread').click()}
 if(e.key.toLowerCase()==='k'&&!voiceSession&&!unavailable){e.preventDefault();composeCard('code')}
});
document.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>navigate(b.dataset.page));
$('back').onclick=()=>{if(voiceSession)return toast('Send or discard your recording first.');if(history.state?.peer)history.back();else navigate('Chats',true)};
$('searchChats').onclick=()=>$('filter').focus();
$('homeMenu').onclick=()=>menu('DevChat',[['Saved notes',()=>openThread(me)],['Create project',groupDialog],['Archived',()=>setChatFilter('archived',true)],['Settings',()=>navigate('Profile')],['Invite friends',inviteFriends]]);
$('settingsForm').oninput=()=>dirtyProfile=true;
$('settingsDialog').querySelector('.dialogHead').onsubmit=e=>{if(!canClose($('settingsDialog')))e.preventDefault()};
function prefs(handle){return options.rooms[handle]??=( {stars:[],hidden:[],cleared:0} )}
function saveOptions(){
 try{localStorage.setItem('devchat-options:'+me.account_id,JSON.stringify(options))}catch{}
 chatListSignature='';document.documentElement.style.setProperty('--message-size',(options.font||15)+'px');
 $('messages').classList.toggle('compact',!!options.compact);$('messages').classList.toggle('pattern',!!options.wallpaper);
}
function startWorkspace(){
 try{options=JSON.parse(localStorage.getItem('devchat-options:'+me.account_id))||{}}catch{options={}}
 options.rooms=Object.assign(Object.create(null),options.rooms);saveOptions();showPage('Chats');
 const ref=new URLSearchParams(location.search);
 history.replaceState({page},'',location.pathname);
 restoreDrafts();
 if(ref.get('profile'))showDeveloper(ref.get('profile')).catch(e=>toast(e.message));
 if(ref.get('join')&&confirm('Join this project and share your profile with its members?'))api('team',{action:'join',token:ref.get('join')}).then(()=>navigate('Projects')).catch(e=>toast(e.message));
}
function persistDrafts(){
 if(!me)return;
 const account=me.account_id,data=JSON.stringify([...drafts]),epoch=authEpoch;
 chatListSignature='';
 writing=writing.then(async()=>{
   if(epoch!==authEpoch)return;
   const db=await openQueueDb(),key=await queueKey(db,account);
   const iv=crypto.getRandomValues(new Uint8Array(12));
   const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(account+':drafts')},key,new TextEncoder().encode(data));
   if(epoch===authEpoch)await idbWrite(db,'keys',s=>s.put({account,key,cipher,iv}));
 }).catch(()=>{});
}
async function restoreDrafts(){
 const account=me.account_id,epoch=authEpoch;
 try{
   const db=await openQueueDb(),r=await idbRequest(db.transaction('keys').objectStore('keys').get(account));
   if(!r?.cipher)return;
   const data=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv,additionalData:new TextEncoder().encode(account+':drafts')},r.key,r.cipher);
   if(epoch!==authEpoch)return;
   for(const [key,value] of JSON.parse(new TextDecoder().decode(data)))if(!drafts.has(key))drafts.set(key,value);
   chatListSignature='';renderChats();
 }catch{}
}
function homeRows(rows){
 const count=chats.filter(c=>c.unread&&!c.muted).length;text('badgeChats',count||'');text('badgeProjects',chats.filter(p=>p.group&&p.unread&&!p.muted).length||'');
 return rows.filter(p=>{
   const f=prefs(p.handle);
   if(f.deleted&&(!p.created_at||p.created_at<=f.deleted))return false;
   if(!!f.archive!==(chatFilter==='archived'))return false;
   if(chatFilter==='favorites'&&!f.favorite||chatFilter==='projects'&&!p.group)return false;
   return true;
 }).map(p=>({...p,unread:p.unread||Number(!!prefs(p.handle).unread)})).sort((a,b)=>Number(!!prefs(b.handle).pin)-Number(!!prefs(a.handle).pin));
}
function gesture(node,hold,swipe){
 let t,x,y,used;
 node.oncontextmenu=e=>{e.preventDefault();if(!used)hold();used=true};
 node.onpointerdown=e=>{used=false;x=e.clientX;y=e.clientY;if(e.pointerType!=='mouse')t=setTimeout(()=>{used=true;hold()},550)};
 node.onpointermove=e=>{if(Math.hypot(e.clientX-x,e.clientY-y)>10)clearTimeout(t)};
 node.onpointercancel=()=>clearTimeout(t);
 node.onpointerup=e=>{clearTimeout(t);if(Math.abs(e.clientX-x)>75&&Math.abs(e.clientY-y)<45){used=true;swipe()}};
 node.addEventListener('click',e=>{if(used){e.stopImmediatePropagation();used=false}},true);
}
function decorateRow(b,p){
 const f=prefs(p.handle),preview=b.querySelector('.preview');
 if(f.pin||p.muted||f.favorite)b.querySelector('.chatName').prepend([f.pin?'⌖':'',p.muted?'◌':'',f.favorite?'★':''].join('')+' ');
 if(options.previews===false||f.cleared&&p.latest<=f.cleared)preview.textContent=p.group?'Project':'@'+p.handle;
 if(p.receipt&&options.previews!==false&&p.latest>f.cleared)preview.textContent=p.receipt+' · '+preview.textContent;
 if(drafts.has(p.handle)&&options.previews!==false)preview.textContent='Draft · '+drafts.get(p.handle).body;
 if(p.activity)preview.textContent=p.activity;
 const toggle=k=>{f[k]=!f[k];saveOptions();renderChats()};
 const clear=async remove=>{
   if(!confirm('Hide current messages on this device? Other members keep their copies.'))return;
   const v=await api('thread?peer='+encodeURIComponent(p.handle));f.cleared=v.messages.at(-1)?.id||0;
   if(remove)f.deleted=Date.now();
   if(vaultSession){delete vaultSession.snapshot.threads[p.handle];cacheVault()}
   if(selected?.handle===p.handle)resetThread();
   drafts.delete(p.handle);persistDrafts();saveOptions();renderChats();
 };
 gesture(b,()=>menu(display(p),[
   [f.pin?'Unpin':'Pin',()=>toggle('pin')],[p.muted?'Unmute':'Mute',async()=>{await api('message',{peer:p.handle,action:'mute',value:!p.muted});refreshChats()}],
   [f.archive?'Unarchive':'Archive',()=>toggle('archive')],[f.favorite?'Remove favorite':'Favorite',()=>toggle('favorite')],
   [f.unread?'Clear unread marker':'Mark unread',()=>toggle('unread')],['Clear local view',()=>clear(false)],['Delete for me',()=>clear(true)],
   ['View profile',!p.group&&(()=>showDeveloper(p.handle))],['Block',!p.group&&p.handle!==me.handle&&(async()=>{await api('block',{peer:p.handle,block:true});refreshThread();refreshChats()})]
 ]),()=>toggle('archive'));
}
function acknowledge(){
 for(const c of chats)if(!c.group&&c.unread&&c.latest> (acks.get(c.handle)||0)){
   acks.set(c.handle,c.latest);api('read',{peer:c.handle,last:c.latest,deliveredOnly:true}).catch(()=>acks.delete(c.handle));
 }
}
function markVisible(){
 const box=$('messages'),last=threadRows.at(-1)?.id;
 if(!selected||!last||last<=readLast||document.hidden||box.scrollHeight-box.scrollTop-box.clientHeight>90)return;
 const seq=threadSeq;readLast=last;api('read',{peer:selected.handle,last}).catch(()=>{if(seq===threadSeq)readLast=0});
}
function checkBottom(){
 const n=$('messages'),away=n.scrollHeight-n.scrollTop-n.clientHeight>90;
 if(!away)pendingNew=0;
 text('jumpEnd',pendingNew?pendingNew+' new ↓':'Latest ↓');show('jumpEnd',away);markVisible();
}
$('messages').onscroll=checkBottom;
$('jumpEnd').onclick=()=>{$('messages').scrollTop=$('messages').scrollHeight};
function activity(value){
 if(!selected||!navigator.onLine||Date.now()-lastActivity<4000)return;
 lastActivity=Date.now();api('message',{peer:selected.handle,action:'activity',value}).catch(()=>{});
}
function sectionPage(title,...tools){
 const box=el('div','pageBody'),head=actions(el('h1','',title),...tools);head.classList.add('pageHead');
 box.append(head);$('workspace').replaceChildren(box);return box;
}
function profileCard(p,own=false){
 const c=el('article','tile'),av=el('div','avatar profileAvatar'),d=p.details||{};
 avatar(av,p);if(own){av.textContent=initials(p.name);if(p.avatar_version){const img=el('img');img.src='/api/avatar/'+p.handle+'?v='+p.avatar_version;av.replaceChildren(img)}}
 const header=el('div');header.append(el('h2','',p.name),el('p','small','@'+(d.username||p.handle)+(d.availability?' · '+d.availability:'')));
 if(p.cover_version){const image=el('img','cover');image.alt='';image.src='/api/portrait?peer='+p.handle+'&v='+p.cover_version;c.append(image)}
 c.append(actions(av,header));
 if(p.developer_role)c.append(el('strong','',p.developer_role));
 if(p.about)c.append(el('p','',p.about));
 const tags=[d.languages,p.skills].filter(Boolean).join(',').split(',').map(x=>x.trim()).filter(Boolean);
 if(tags.length)c.append(actions(...tags.map(t=>el('span','skillChip',t))));
 for(const k of ['organization','interests'])if(d[k])c.append(el('p','small',d[k]));
 if(d.github)c.append(link('GitHub ↗',d.github));if(d.portfolio)c.append(link('Portfolio ↗',d.portfolio));
 return c;
}
async function showDeveloper(handle){
 const epoch=authEpoch,{profile:p}=await api('profile/view?handle='+encodeURIComponent(handle));
 if(epoch!==authEpoch)return;
 const d=sheet('Developer profile');d.append(profileCard(p,p.handle===me.handle),btn('Message',()=>{d.close();openThread(p)},'primary action'));
}
async function projectListings(){
 const d=sheet('Public projects'),q=field(d,'Search by project, skill or language','query','search'),list=el('div','tiles');
 d.append(list);let ticket=0,timer;
 async function find(){
   const seq=++ticket;list.replaceChildren(el('div','skeleton'));
   try{
     const v=await api('public-projects?q='+encodeURIComponent(q.value));
     if(!d.open||seq!==ticket)return;
     list.replaceChildren();
     for(const item of v.projects){
       const card=el('article','tile');
       card.append(el('strong','',item.name),el('p','',item.description),el('small','small',[item.technologies,item.skills].filter(Boolean).join(' · ')),
         btn('View owner · '+item.owner,()=>showDeveloper(item.handle),'textBtn'));
       list.append(card);
     }
     if(!v.projects.length)list.append(el('p','small','No listed projects match. Owners can list a project in Advanced options.'));
   }catch(e){if(ticket===seq)list.textContent=e.message}
 }
 q.oninput=()=>{clearTimeout(timer);timer=setTimeout(find,360)};find();
}
function myProfileLink(){return location.origin+'/?profile='+encodeURIComponent(me.handle)}
// Parse profile links locally so the search API receives only the username.
function developerQuery(value){
 const term=value.trim();
 if(!/^[a-z][a-z\d+.-]*:|^\/\//i.test(term))return term;
 let url;
 try{url=new URL(term)}catch{}
 if(url&&[location.origin,'https://devchat-oliver.vercel.app','https://devchat.oliverchibala.workers.dev'].includes(url.origin)
    &&url.pathname==='/'&&!url.username&&!url.password&&!url.hash&&[...url.searchParams].length===1){
   const handle=url.searchParams.get('profile');
   if(handle&&/^[a-z0-9_]{3,24}$/i.test(handle))return '@'+handle;
 }
 throw Error('Paste a DevChat profile link from Profile → Copy link, or enter a username.');
}
function discoverPage(){
 const box=sectionPage('Discover',btn('Projects',()=>projectListings()),btn('Connections',()=>search(true)));
 const q=field(box,'Find developers','query','search');q.placeholder='Username, profile link, name or skill';
 q.autocapitalize='none';q.spellcheck=false;
 const mine='@'+(me.details?.username||me.handle);
 const shortcuts=actions(btn('Copy my profile link',()=>copy(myProfileLink(),'Profile link copied. Send it to your friend.')),
   btn('Copy my username',()=>copy(mine,'Username copied.'),'textBtn'));
 box.append(shortcuts);
 const categories=['Frontend','Backend','Full-stack','Mobile','UI/UX','Data science','Cybersecurity','Machine learning','Student','Open source','Available'];
 const chips=actions(...categories.map(k=>btn(k,()=>{q.value=k;search(false)},'chip')));chips.classList.add('scrollChips');
 const list=el('div','tiles');box.append(chips,list);
 let ticket=0,timer;
 async function search(contacts=false,after=''){
   clearTimeout(timer);
   const seq=++ticket;
   if(!after)list.replaceChildren(el('div','skeleton'));
   try{
     const term=contacts?'':developerQuery(q.value);
     const exactOnly=!contacts&&term!==q.value.trim(); // A profile link identifies one person.
     const v=exactOnly?{results:[]}:await api('discover?'+new URLSearchParams({q:term,after,...contacts?{connections:'1'}:{}}));
     if(ticket!==seq||!box.isConnected)return;
     if(!contacts&&!after&&/^@?[a-zA-Z0-9_]{3,24}$/.test(term)&&!v.results.some(p=>p.handle===term.toLowerCase().replace(/^@/,''))){
       const exact=await api('search?q='+encodeURIComponent(term));
       if(ticket!==seq||!box.isConnected)return;
       const person=exact.results[0];
       if(person?.handle===me.handle&&term.startsWith('@')){
         list.replaceChildren(el('p','small','That’s your profile. Send your link to a friend so they can message you.'));
         return;
       }
       if(person&&person.handle!==me.handle&&!v.results.some(p=>p.handle===person.handle))v.results.unshift({...person,exact:true});
     }
     if(!after)list.replaceChildren();
     for(const p of v.results){
       const c=profileCard(p),button=(label,action)=>btn(label,async()=>{await api('connections',{action,handle:p.handle});search(contacts)});
       const bar=actions(btn('Message',()=>openThread(p),'primary'),btn('Profile',()=>showDeveloper(p.handle)));
       if(!p.exact)bar.append(p.connection==='connected'?button('Disconnect','remove'):p.connection==='sent'?button('Cancel request','remove'):p.connection==='received'?button('Accept','accept'):button('Connect','connect'));
       if(p.connection==='received')bar.append(button('Decline','remove'));
       bar.append(btn(prefs(p.handle).favorite?'★ Favorite':'☆ Favorite',()=>{const f=prefs(p.handle);f.favorite=!f.favorite;saveOptions();search(contacts)},'textBtn'));
       c.append(bar);list.append(c);
     }
     if(!v.results.length&&!after)list.append(el('p','small',contacts?'No connections or requests yet.':term?'No matches. Ask your friend for their exact username or profile link.':'Looking for a friend? Ask them to send you their link from Profile → Copy link. Paste it above and tap Message.'));
     if(v.more)list.append(btn('More developers',e=>{e.currentTarget.remove();search(contacts,v.results.at(-1).handle)}));
     if(!contacts&&!term&&!after&&chats.some(c=>!c.group&&c.handle!==me.handle)){
       const recent=el('div','tile');recent.append(el('strong','','Recent conversations'));
       for(const p of chats.filter(c=>!c.group&&c.handle!==me.handle).slice(0,5))recent.append(btn(p.name,()=>openThread(p),'menuItem'));
       list.append(recent);
     }
   }catch(e){if(ticket===seq)list.replaceChildren(el('p','error',e.message))}
 }
 q.oninput=()=>{ticket++;clearTimeout(timer);list.replaceChildren();timer=setTimeout(()=>search(),320)};
 q.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();clearTimeout(timer);search()}};
 search();
}
function editProfileFields(){
 const privacy=$('privacyFields');privacy.replaceChildren();
 for(const [key,label] of [['hideSeen','Hide last seen'],['hideOnline','Hide online status'],['privateProfile','Hide bio, links, skills and cover from others']]){
   field(privacy,label,key,'checkbox',me.preferences[key]);
 }
 const privateToggle=privacy.querySelector('[name=privateProfile]');
 privateToggle.onchange=()=>{$('directory').disabled=privateToggle.checked;if(privateToggle.checked)$('directory').checked=false};
 privateToggle.onchange();
 dirtyProfile=false;fieldsUI($('profileFields'),profileFields,me.details);$('directory').checked=!!me.directory;$('shareReads').checked=!!me.share_reads;
}
function profileEdits(){return {preferences:{...me.preferences,...values($('privacyFields'))},details:values($('profileFields')),directory:$('directory').checked,share_reads:$('shareReads').checked}}
function usernameDialog(){
 const d=sheet('Choose username');
 const input=field(d,'Public username','username','text',me.details?.username||'',24);
 input.autocapitalize='none';input.spellcheck=false;
 d.append(el('p','small','Use 3–24 letters, numbers or underscores. Your original profile link still works.'));
 d.append(btn('Save username',async()=>{
   const epoch=authEpoch,v=await api('username',{username:input.value});
   if(epoch!==authEpoch)return;
   me=v.profile;text('shareHandle','@'+(me.details.username||me.handle));d.close();profilePage();toast('Username saved.');
 },'primary action'));
 input.focus();
}
function profilePage(){
 const box=sectionPage('Profile',btn('Edit profile',settings,'primary')),c=profileCard(me,true),url=myProfileLink();
 const photo=field(c,'Cover image','cover','file');photo.accept='image/*';
 photo.onchange=async()=>{if(photo.files[0])try{me.cover_version=await uploadPortrait(me.handle,photo.files[0]);profilePage()}catch(e){toast(e.message)}};
 if(me.cover_version)c.append(btn('Remove cover',async()=>{me.cover_version=await uploadPortrait(me.handle);profilePage()},'textBtn'));
 c.append(btn('Choose username',usernameDialog,'textBtn'));c.append(actions(btn('Copy link',()=>copy(url,'Profile link copied.')),btn('Share',()=>window.devchatAndroid?.connected?window.devchatAndroid.share(url):navigator.share?navigator.share({url}):copy(url,'Profile link copied.')),btn('QR code',()=>profileQR(url)),btn('Public profile',()=>showDeveloper(me.handle))));
 box.append(c);
 const list=el('div','tile');box.append(list);
 if(isAdmin)list.append(btn('Administration',()=>$('adminOpen').click(),'menuItem'));
 for(const [label,fn] of [['Account & privacy',settings],['Appearance & chats',appearance],['Notifications',preferences],['Storage & data',dataSettings],['Offline mode',offlineSettings],['Developer preferences',developerSettings],['Security & blocked users',security],['Invite friends',inviteFriends],['Help & about',about],['Sign out',()=>$('signOut').click()]])list.append(btn(label+'  ›',fn,'menuItem'));
 const projects=chats.filter(c=>c.group);
 if(projects.length)box.append(el('h2','','My projects'),actions(...projects.map(p=>btn(p.name,()=>openThread(p)))));
}
function appearance(){
 const d=sheet('Appearance & chats');
 field(d,'Theme','theme',['system','light','dark'],themePreference).onchange=e=>setTheme(e.target.value);
 field(d,'Message size','font',['14','15','17','20'],String(options.font||15)).onchange=e=>{options.font=e.target.value;saveOptions()};
 for(const [key,label] of [['compact','Compact spacing'],['wallpaper','Dotted wallpaper'],['previews','Message previews'],['enter','Enter to send']]){
   field(d,label,key,'checkbox',options[key]??['previews','enter'].includes(key)).onchange=e=>{options[key]=e.target.checked;saveOptions()};
 }
 d.append(btn('Archived conversations',()=>{d.close();navigate('Chats');setChatFilter('archived',true)}));
}
async function uploadPortrait(peer,file){
 const body=file?await imageBlob(file,true):null;
 const r=await fetch('/api/portrait?peer='+encodeURIComponent(peer)+(file?'':'&remove=1'),{method:'POST',headers:{'content-type':'image/jpeg'},body});
 if(!r.ok)throw Error((await r.json()).error);
 return (await r.json()).version;
}
function preferences(){
 const d=sheet('Notifications');
 const controls=el('div');d.append(controls);
 for(const [key,label] of [['muteDirect','Mute direct notifications'],['muteGroups','Mute group notifications'],['mentionsOnly','Groups · mentions only'],['dnd','Do not disturb']]){
   const checkbox=field(controls,label,key,'checkbox',me.preferences[key]);
   checkbox.onchange=async()=>{try{const v=await api('preferences',{key,value:checkbox.checked});me.preferences=v.preferences;refreshAlerts()}catch(e){feedback(e.message);checkbox.checked=!checkbox.checked}};
 }
 moveSettings(d,[$('togglePush').closest('.settingRow'),$('testPush')]);
}
function moveSettings(d,nodes){
 const place=nodes.map(n=>{const p=document.createComment('setting');n.before(p);d.append(n);return p});
 refreshFeatureSettings();d.addEventListener('close',()=>place.forEach((p,i)=>p.replaceWith(nodes[i])));
}
function developerSettings(){
 const d=sheet('Developer preferences');
 field(d,'Default snippet language','language',Object.keys(languages),options.language||'Python').onchange=e=>{options.language=e.target.value;saveOptions()};
 d.append(el('p','small','Use backticks for inline code or three backticks on separate lines for a code block. Highlight text with **bold**.'));
}
function offlineSettings(){
 const d=sheet('Offline mode');
 moveSettings(d,[$('toggleOffline').closest('.settingRow'),$('settingsQueue'),$('vaultOpen').closest('.settingRow'),$('vaultDelete')]);
 navigator.storage?.estimate().then(v=>d.append(el('p','small','Used on this device · '+sizeText(v.usage))));
 if(androidBuild){d.append(el('p','small','The DevChat interface is stored on this phone. Enable the vault to keep recent conversations offline.'));return}
 d.append(btn('Refresh offline cache',async()=>{const reg=await navigator.serviceWorker.ready;await reg.update();for(const k of await caches.keys())if(k.startsWith('devchat-shell-')){const cache=await caches.open(k);await cache.addAll(await cache.keys())}feedback('Cached app refreshed.')}))
}
async function security(){
 const d=sheet('Security'),v=await api('security');
 d.append(btn('Phone number · Optional',phoneSettings,'menuItem'));
 for(const s of v.sessions)d.append(el('p','small',(s.current?'This device':'Other session')+' · Expires '+dateLabel(s.expires_at)));
 d.append(btn('Sign out other devices',async()=>{await api('security',{action:'revoke'});d.close();toast('Other sessions closed. Notifications reset.')}))
 const old=field(d,'Current password','current','password','',128),next=field(d,'New password · 6–128 characters','password','password','',128);
 d.append(btn('Change password',async()=>{await api('security',{action:'password',current:old.value,password:next.value});d.close();toast('Password changed. Other sessions closed.')}))
 for(const p of v.blocked)d.append(btn('Unblock @'+p.handle,async()=>{await api('block',{peer:p.handle,block:false});d.close()}));
}
function about(){
 const d=sheet('About DevChat');
 d.append(el('strong','','DevChat 3.4.1'),el('p','small','Connect. Build. Collaborate.'),el('p','','Start in Discover. Search by skill or enter an exact username. Use the code button to share a snippet, then tap a line to review it.'),el('p','','Messages and media are stored on the service. Share only content you have permission to share. Use message options to report abuse.'),btn('Install DevChat',installApp),el('p','ownerCredit','Owner and developer · Oliver Chibala'));
}
function setupProject(){
 $('groupPhoto').value='';const box=$('memberPicker');box.replaceChildren();chosen.clear();$('groupViewer').checked=false;$('projectDescription').value='';$('advancedProject').open=false;$('projectListed').checked=false;
 const {description,...advanced}=projectFields;fieldsUI($('projectFields'),advanced);
 $('groupDialog').querySelector('.projectInputs').scrollTop=0;
 const q=field(box,'Members · optional','member','search');q.placeholder='Name, skill or exact username';
 const names=new Map(),chips=actions(),results=el('div','picker');box.append(chips,results);
 let timer,ticket=0;
 function paint(){
   chips.replaceChildren(el('small','',chosen.size?chosen.size+' of 20 selected':'Add teammates now or later'));
   for(const handle of chosen)chips.append(btn((names.get(handle)||'@'+handle)+' ×',()=>{chosen.delete(handle);paint()},'chip'));
 }
 async function load(){
   const term=q.value.trim(),seq=++ticket;
   try{
     const v=await api('discover?q='+encodeURIComponent(term));
     if(term){const exact=await api('search?q='+encodeURIComponent(term));v.results.unshift(...exact.results)}
     else v.results.unshift(...chats.filter(c=>!c.group).sort((a,b)=>(+!!prefs(b.handle).favorite)-(+!!prefs(a.handle).favorite)));
     if(seq!==ticket)return;results.replaceChildren();
     for(const p of new Map(v.results.map(p=>[p.handle,p])).values())if(p.handle!==me.handle){
       names.set(p.handle,p.name);results.append(btn(p.name+'  '+(p.details?.username?'@'+p.details.username:''),()=>{if(chosen.size<20)chosen.add(p.handle);paint()},'menuItem'));
     }
     if(term&&!results.children.length)results.append(el('p','small','No matches. Try an exact username.'));
   }catch(e){text('groupError',e.message)}
 }
 q.oninput=()=>{clearTimeout(timer);timer=setTimeout(load,300)};q.onkeydown=e=>{if(e.key==='Enter')e.preventDefault()};paint();load();
}
function teamControls(list){
 const p=selected;
 show('leaveGroup',!p.is_owner);list.prepend(el('p','small',p.details?.description));
 const run=async(action,handle,value)=>{
   const result=await api('team',{peer:p.handle,action,handle,value});
   if(result.token)return copy(location.origin+'/?join='+result.token,'24-hour invite link copied.');
   $('groupInfoDialog').close();await refreshThread();refreshChats();toast('Project updated.');
 };
 for(const [i,row] of [...list.querySelectorAll('.memberRow')].entries()){
   const m=p.members[i];row.append(el('small','',m.role));
   if(m.role!=='Owner'&&m.handle!==me.handle&&(p.is_owner||p.admin&&m.role!=='Administrator'))row.append(btn('Manage',()=>{
     const items=[['Remove member',()=>run('remove',m.handle)]];
     if(p.is_owner){
       for(const role of ['Administrator','Contributor','Viewer'])items.push([role,()=>run('role',m.handle,role)]);
       items.push(['Transfer ownership',()=>confirm('Transfer ownership to @'+m.handle+'?')&&run('transfer',m.handle)]);
     }
     menu(m.name,items);
   },'textBtn'));
 }
 if(p.admin){
   const photo=field(list,'Project image','photo','file');photo.accept='image/*';
   photo.onchange=async()=>{try{if(photo.files[0]){await uploadPortrait(p.handle,photo.files[0]);refreshThread();refreshChats();feedback('Image updated.')}}catch(e){feedback(e.message)}};
   const q=field(list,'Add by exact username','handle');list.append(btn('Add member',()=>run('add',q.value.trim().replace(/^@/,''))));
   if(p.is_owner)list.append(actions(btn('Copy new 24h link',()=>run('link')),btn('Revoke link',()=>run('revoke'))));
 }
 list.append(btn('Project workspace',()=>{$('groupInfoDialog').close();navigate('Projects');projectView(p)}));
}
async function projectsPage(){
 const box=sectionPage('Projects',btn('New project',groupDialog,'primary')),list=el('div','tiles');
 box.append(list);list.append(el('div','skeleton'));
 try{
   const {chats:rows}=await api('chats');if(!box.isConnected)return;list.replaceChildren();
   for(const p of rows.filter(c=>c.group)){
     const c=el('article','tile');c.append(iconNode('folder'),el('h2','',p.name),el('p','small',p.member_count+' members'),actions(btn('Workspace',()=>projectView(p),'primary'),btn('Chat',()=>openThread(p))));list.append(c);
   }
   if(!list.children.length)list.append(el('p','small','Start a project and invite your teammates when you’re ready.'));
 }catch(e){list.textContent=e.message}
}
async function projectView(p){
 const d=sheet(p.name,'wide'),query='?peer='+encodeURIComponent(p.handle),{peer}=await api('thread'+query);
 const tabs=actions(),body=el('div','projectContent');d.append(tabs,body);tabs.classList.add('scrollChips');
 async function tab(name){
   selectedTab=name;body.replaceChildren(el('div','skeleton'));
   for(const b of tabs.children)b.classList.toggle('active',b.textContent===name);
   const {items,progress}=await api('project'+query);if(!d.open||selectedTab!==name)return;
   body.replaceChildren();
   const jump=async m=>{d.close();await openThread(peer);if(m)jumpMessage(m.id)};
   if(name==='Overview'){
     const details=peer.details;
     body.append(el('p','',details.description||'Private project'),el('p','small',[details.technologies,details.milestone].filter(Boolean).join(' · ')),el('strong','',progress.done+' of '+progress.total+' tasks completed'));
     const meter=el('progress');meter.max=progress.total||1;meter.value=progress.done;body.append(meter);
     if(details.repository)body.append(link('Repository ↗',details.repository));
     body.append(btn('Open team chat',()=>jump(),'primary'));
     if(peer.is_owner||peer.admin&&!details.listed)body.append(btn('Edit project',()=>{const form=sheet('Project details'),fields=el('div');form.append(fields);fieldsUI(fields,projectFields,details);
       const listed=peer.is_owner&&field(form,'List name, description, skills and owner in Discover','listed','checkbox',!!details.listed);
       form.append(btn('Save',async()=>{const next=values(fields);if(listed)next.listed=listed.checked;await api('team',{action:'details',peer:p.handle,details:next,listed:next.listed});peer.details=next;form.close();tab(name)}))}));
     return;
   }
   if(name==='Members'){for(const m of peer.members)body.append(el('p','',m.name+' · '+m.role));body.append(btn('Team details',async()=>{await jump();groupDetails()}));return}
   if(name==='Tasks'){
     const board=el('div','board');body.append(btn('New task',async()=>{await jump();composeCard('task')}),board);
     for(const stage of stages){
       const col=el('div','column');col.append(el('strong','',stage));board.append(col);
       for(const m of items.filter(m=>m.kind==='task'&&m.state===stage)){
         const card=el('article','tile');card.append(btn(m.body,()=>jump(m),'textBtn'),el('small','',m.info.assignee?'@'+m.info.assignee:'Unassigned'));
         if(peer.admin||m.outgoing||me.handle===m.info.assignee)field(card,'Move to','status',stages,stage).onchange=async e=>{
           try{await api('message',{peer:p.handle,action:'state',id:m.id,value:e.target.value});await tab(name)}catch(err){e.target.value=m.state;feedback(err.message)}
         };
         col.append(card);
       }
     }return;
   }
   const kinds={Bugs:['bug'],Reviews:['code'],Resources:['file','repository'],Announcements:['announcement']}[name];
   for(const m of items.filter(m=>!kinds||kinds.includes(m.kind)))body.append(btn(dateLabel(m.created_at)+' · @'+m.author+' · '+(m.info.title||m.body.slice(0,85)),()=>jump(m),'menuItem'));
   if(!body.childElementCount)body.append(el('p','small','Nothing shared here yet.'));
 }
 for(const name of ['Overview','Tasks','Bugs','Reviews','Resources','Announcements','Members','Activity'])tabs.append(btn(name,()=>tab(name),'chip'));
 await tab('Overview');
}
// Render only a small, explicit subset. No raw HTML or user-defined link protocols.
function richText(parent,body){
 const fragment=document.createDocumentFragment();
 const pattern=/```([\w+#. -]{0,24})\n([\s\S]*?)```|`([^`\n]+)`|\*\*([^*\n]+)\*\*|https:\/\/github\.com\/[\w-]+\/[\w.-]+/g;
 let start=0;
 for(const m of body.matchAll(pattern)){
   fragment.append(body.slice(start,m.index));start=m.index+m[0].length;
   if(m[2]!==undefined){
     const box=el('div','sharedCode'),code=m[2].replace(/\n$/,'');
     box.append(actions(el('small','',m[1].trim()||'Code'),btn('Copy code',()=>copy(code,'Code copied.'),'textBtn')),sourceLines({body:code}));
     fragment.append(box);
   }else if(m[3])fragment.append(el('code','inlineCode',m[3]));
   else if(m[4])fragment.append(el('strong','',m[4]));
   else{
     const repo=link(m[0],m[0]);repo.className='repoLink';fragment.append(repo);
   }
 }
 fragment.append(body.slice(start));parent.append(fragment);
}
let feedRefresh=null;
function updatesPage(){
 const epoch=authEpoch,box=sectionPage('Updates',btn('Refresh',()=>load(true)));
 box.classList.add('updateFeed');
 const active=()=>box.isConnected&&epoch===authEpoch&&page==='Updates';
 const c=el('details','tile updateComposer'),prompt=el('summary'),av=el('div','avatar',initials(me.name));
 prompt.append(av,el('span','','Share an update…'));c.append(prompt);
 const body=field(c,'Milestone, discovery or question','body','area','',800),audience=field(c,'Audience','audience',['Connections','Everyone']),temporary=field(c,'Expire after 24 hours','temporary','checkbox'),file=field(c,'Screenshot (optional)','photo','file');
 body.placeholder='Share code, a project link or your latest progress…';file.accept='image/*';
 c.append(btn('Post update',async()=>{
   const b={body:body.value,audience:audience.value,temporary:temporary.checked};
   if(!b.body.trim())return body.focus();
   if(file.files[0]){
     const blob=await imageBlob(file.files[0],true);
     if(!active())return;
     const res=await fetch('/api/updates',{method:'POST',headers:{'content-type':'image/jpeg','x-update':encodeURIComponent(JSON.stringify(b))},body:blob});
     if(!res.ok)throw Error((await res.json()).error);
   }else await api('updates',b);
   if(!active())return;
   body.value='';file.value='';temporary.checked=false;c.open=false;await load(true);
 },'primary'));
 const status=el('p','small','Loading updates…'),feed=el('div'),saved=new Set(options.savedUpdates||[]);
 status.role='status';
 let posts=[],loading=false,pending=false,last=0,onlySaved=false,signature='';
 const toggle=btn('Saved',()=>{onlySaved=!onlySaved;toggle.textContent=onlySaved?'All updates':'Saved';render()},'chip');
 box.querySelector('.pageHead').append(toggle);box.append(c,status,feed);
 function render(){
   feed.replaceChildren();
   for(const p of posts){
     if(onlySaved&&!saved.has(p.id))continue;
     const card=el('article','tile'),head=el('div','postAuthor'),by=el('div'),content=el('div','updateBody');
     by.append(el('strong','',p.name),el('small','',dateLabel(p.created)+' · '+p.audience+(p.expires?' · 24 h':'')));
     head.append(el('div','avatar',initials(p.name)),by);richText(content,p.body);card.append(head,content);
     if(p.photo){const img=el('img','attachmentPhoto');img.alt='Shared screenshot';mediaPreview(img,'/api/updates?photo='+p.id,card)}
     for(const r of p.replies)card.append(el('p','small',(r.name||r.handle)+' · '+r.body));
     const send=async body=>{await api('updates',{post:p.id,body});if(active())await load(true)};
     const save=btn(saved.has(p.id)?'Saved ✓':'Save',()=>{
       if(saved.has(p.id))saved.delete(p.id);else saved.add(p.id);
       options.savedUpdates=[...saved].slice(-150);saveOptions();
       save.textContent=saved.has(p.id)?'Saved ✓':'Save';if(onlySaved)render();
     },'chip');
     const reply=btn('Reply',()=>{
       const d=sheet('Reply'),value=field(d,'Comment','reply','area','',800);
       d.append(btn('Send',async()=>{await send(value.value);d.close()},'primary action'));value.focus();
     },'chip');
     const bar=actions(reply,btn('👍',()=>send('👍'),'chip'),btn('🎉',()=>send('🎉'),'chip'),save);
     if(p.handle===me.handle)bar.append(btn('Edit',()=>{
       const d=sheet('Edit update'),value=field(d,'Your update','body','area',p.body,800);
       d.append(btn('Save changes',async()=>{
         await api('updates',{edit:p.id,body:value.value});d.close();if(active())await load(true);
       },'primary action'));
     },'textBtn'));
     else bar.append(btn('Report',()=>{openReport(p.handle);$('reportDetails').value=('Update #'+p.id+' · '+p.body).slice(0,600)},'textBtn'),btn('Block',async()=>{await api('block',{peer:p.handle,block:true});if(active())await load(true)},'textBtn'));
     card.append(bar);feed.append(card);
   }
   status.textContent=feed.childElementCount?'':onlySaved?'No saved posts in recent updates on this device.':'No updates yet. Share a milestone or connect with developers to see their posts.';
 }
 async function load(force=false){
   if(!active())return;
   if(loading){pending ||= force;return}
   if(!force&&(Date.now()-last<(dataSaver()?180000:60000)||c.open||document.querySelector('dialog[open]')))return;
   loading=true;last=Date.now();
   try{
     const v=await api('updates');if(!active())return;
     const next=JSON.stringify(v.posts);
     if(next!==signature||force||status.textContent){signature=next;posts=v.posts;render()}
   }catch{if(active())status.textContent='Could not refresh updates. Check your connection and tap Refresh.'}
   finally{loading=false;if(pending){pending=false;load(true)}}
 }
 feedRefresh=load;load(true);
}
$('adminOpen').addEventListener('click',async()=>{
 try{const v=await api('admin/summary');text('stats',v.developers+' developers · '+v.active+' active · '+v.projects+' project groups · '+v.messages+' messages · '+v.pending+' reports · '+sizeText(v.bytes)+' of '+sizeText(v.maxBytes)+' · '+sizeText(v.voiceBytes)+' audio · '+v.objects+' objects'+(v.bytes>=v.maxBytes*.85||v.objects>=v.maxObjects*.85?' · Storage nearly full':''))}catch(e){text('stats',e.message)}
});

function profileQR(url,title='Share profile'){
 const qr=qrcode(0,'M');qr.addData(url);qr.make();
 const n=qr.getModuleCount(),canvas=el('canvas');
 canvas.width=canvas.height=(n+8)*7;canvas.style.cssText='width:min(100%,320px);margin:auto';
 canvas.ariaLabel=title+' QR code';
 const ctx=canvas.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#101828';
 for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*7,(y+4)*7,7,7);
 sheet(title).append(canvas,el('p','small',url));
}

async function phoneSettings(){
 const d=sheet('Phone number'),epoch=authEpoch;
 const info=el('p','small','Checking verification…');info.role='status';d.append(info);
 const valid=()=>epoch===authEpoch&&d.open;
 let state;
 try{state=await api('phone')}catch{info.textContent='Could not check your phone number. Try again later.';return}
 function render(){
   if(!valid())return;
   d.querySelectorAll('form,.feedback,.phoneRemove').forEach(n=>n.remove());
   info.textContent=state.ending?'Verified number ending in '+state.ending+'.':
     state.available?'Add a private number to your account. You’ll still sign in with email.':'Text verification is currently unavailable. You can still use all of DevChat.';
   if(state.ending){
     d.append(btn('Remove number',async()=>{
       if(!confirm('Remove the verified number from your account?'))return;
       await api('phone/remove',{});state.ending=null;render();
     },'secondary action phoneRemove'));
     return;
   }
   if(!state.available)return;
   const form=el('form');
   const phone=field(form,'Phone number','phone','tel','',28);
   phone.autocomplete='tel';phone.placeholder='+260 97 000 0000';phone.required=true;
   const code=field(form,'Verification code','code','text','',10);
   code.autocomplete='one-time-code';code.inputMode='numeric';code.pattern='[0-9]{4,10}';
   code.required=true;code.disabled=true;code.parentElement.classList.add('hidden');
   const submit=el('button','primary action','Send code');submit.type='submit';
   const edit=btn('Change number or resend',()=>render(),'textBtn hidden');
   form.append(submit,edit);d.append(form);
   form.onsubmit=async e=>{
     e.preventDefault();
     if(submit.disabled||!valid())return;
     submit.disabled=true;edit.disabled=true;
     try{
       if(code.disabled){
         const number=phone.value;phone.readOnly=true;
         await api('phone/request',{phone:number});
         if(!valid())return;
         info.textContent='Enter the code sent to the number ending in '+number.replace(/\D/g,'').slice(-4)+'.';
         phone.value='';phone.disabled=true;phone.parentElement.classList.add('hidden');
         code.disabled=false;code.parentElement.classList.remove('hidden');
         edit.classList.remove('hidden');submit.textContent='Verify number';code.focus();
       }else{
         state=await api('phone/confirm',{code:code.value});code.value='';render();
       }
     }catch(e){if(valid()){phone.readOnly=false;info.textContent=e.message}}
     finally{submit.disabled=false;edit.disabled=false}
   };
 }
 render();
}

// Public links are independent of the current account, chat and project invite.
function inviteFriends(){
 const d=sheet('Invite friends');
 d.append(el('p','small','These links open DevChat. To start a chat with you, send your profile link instead.'));
 d.append(btn('Copy my profile link',()=>copy(myProfileLink(),'Profile link copied.'),'primary'));
 const relay='https://devchat.oliverchibala.workers.dev';
 const links=[['Open DevChat in a browser',location.origin+'/'],['Download DevChat for Android',location.origin===relay?relay+'/download':'https://devchat-android.vercel.app/']];
 if(location.origin==='https://devchat-oliver.vercel.app')links.push(['If the links time out · Web and Android',relay+'/download']);
 for(const [title,url] of links){
   const section=el('section','inviteLink');
   const label=el('strong','',title),address=el('p','small',url);
   const copyButton=btn('Copy link',async()=>{
     try{await navigator.clipboard.writeText(url);copyButton.textContent='Copied';setTimeout(()=>copyButton.textContent='Copy link',2200)}
     catch{feedback('Select the link above to copy it.')}
   });
   const bar=actions(copyButton,btn('QR code',()=>profileQR(url,'Invite friends')));
   if(window.devchatAndroid?.connected||navigator.share)bar.prepend(btn('Share',async()=>{
     if(window.devchatAndroid?.connected)return window.devchatAndroid.share(url);
     try{await navigator.share({title:'DevChat',url})}catch(e){if(e.name!=='AbortError')throw e}
   }));
   section.append(label,address,bar);d.append(section);
 }
}
